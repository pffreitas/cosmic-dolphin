import {
  AskDecoder,
  SearchFailure,
  searchClient,
  searchFailure,
  streamAsk,
} from "../search-v2";
import { supabase } from "../supabase";
import { fetch as expoFetch } from "expo/fetch";
import type { SearchAskEventV2 } from "@cosmic-dolphin/api-client";
jest.mock("../supabase", () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
const runId = "11111111-1111-4111-8111-111111111111";
const start = {
  event: "start",
  runId,
  sequence: 0,
  intent: {
    query: "café",
    scope: {
      readStatus: "all" as const,
      dateRange: "any" as const,
      archive: "all" as const,
    },
  },
  dateAnchor: "2026-12-04T00:00:00Z",
  ownerRevision: "1",
  policyVersion: "p",
  coverage: {
    literal: "ok",
    semantic: "ok",
    status: "complete",
    unembeddedSaves: 0,
  },
};
const sources = {
  event: "sources",
  runId,
  sequence: 1,
  sources: [
    {
      number: 1,
      bookmarkId: "save",
      title: "One café",
      domain: "example.com",
      passages: [
        {
          field: "article",
          origin: "extracted_article",
          text: "café",
          ranges: [],
          sourceVersion: "v",
          evidenceToken: "token",
        },
      ],
    },
  ],
};
const delta = {
  event: "delta",
  runId,
  sequence: 2,
  text: "The café is open. [1] ",
};
const done = {
  event: "done",
  runId,
  sequence: 3,
  outcome: "answered",
  usedSourceNumbers: [1],
};
const frame = (value: object, newline = "\n") =>
  `event: ${(value as any).event}${newline}data: ${JSON.stringify(value)}${newline}${newline}`;
const bytes = (s: string) => new TextEncoder().encode(s);
function parse(text: string, fragments = 1) {
  const result: SearchAskEventV2[] = [];
  const parser = new AskDecoder(runId, (event) => result.push(event));
  const input = bytes(text);
  for (let i = 0; i < input.length; i += fragments)
    parser.push(input.slice(i, i + fragments));
  parser.end();
  return result;
}
it.each(["\n", "\r\n"])(
  "decodes byte-fragmented UTF8, comments and multiline JSON with %p framing",
  (newline) => {
    const text =
      ": heartbeat" +
      newline +
      newline +
      frame(start, newline) +
      frame(sources, newline) +
      frame(delta, newline).replace(
        "data: {",
        "data: {\n data: ".replace(" data: ", "data: "),
      ) +
      frame(done, newline);
    expect(parse(text)).toHaveLength(4);
    expect(parse(text)[2]).toMatchObject({ text: delta.text });
  },
);
it.each([
  [frame(start) + frame(sources) + frame(delta), "EOF before terminal"],
  [
    frame(start) + frame(sources) + frame(delta) + frame(done).trimEnd(),
    "missing final blank delimiter",
  ],
  [
    frame(start) + frame({ ...sources, sequence: 2 }) + frame(done),
    "sequence gap",
  ],
  [frame(start) + frame({ ...sources, runId: "foreign" }), "wrong run"],
  [
    frame(start) +
      frame(sources) +
      frame({ ...delta, text: "No citation." }) +
      frame(done),
    "unattributed text",
  ],
  [
    frame(start) +
      frame(sources) +
      frame({ ...delta, text: "Unknown [2]" }) +
      frame(done),
    "foreign citation",
  ],
  [frame(start) + frame(sources) + frame(done) + frame(delta), "post-terminal"],
  [
    frame(start) + frame({ event: "mystery", runId, sequence: 1 }),
    "unknown event",
  ],
])("rejects %s (%s)", (text) => {
  expect(() => parse(text as string)).toThrow("STREAM_INVALID");
});
it("rejects invalid UTF8 and oversize frames", () => {
  const decoder = new AskDecoder(runId, () => {});
  expect(() => decoder.push(new Uint8Array([0xff]))).toThrow("STREAM_INVALID");
  expect(() => parse("data: " + "x".repeat(131073), 1024)).toThrow(
    "STREAM_INVALID",
  );
});
it.each([
  {
    terminal: { ...done, usedSourceNumbers: [] },
    reason: "missing emitted citation",
  },
  {
    terminal: { ...done, usedSourceNumbers: [1, 1] },
    reason: "duplicate terminal citation",
  },
  {
    terminal: { ...done, outcome: "abstained", usedSourceNumbers: [] },
    reason: "cited abstention",
  },
  {
    terminal: {
      ...done,
      event: "error",
      code: "ASK_TIMEOUT",
      usedSourceNumbers: [],
    },
    reason: "error omits emitted citation",
  },
])("retains attributed prose but rejects $reason", ({ terminal }) => {
  const received: SearchAskEventV2[] = [];
  const decoder = new AskDecoder(runId, (event) => received.push(event));
  decoder.push(bytes(frame(start) + frame(sources) + frame(delta)));
  expect(() => decoder.push(bytes(frame(terminal)))).toThrow("STREAM_INVALID");
  expect(received.map((event) => event.event)).toEqual([
    "start",
    "sources",
    "delta",
  ]);
  expect(received[2]).toMatchObject({ text: delta.text });
});
it.each(["", " [1] ", "... [1] "])(
  "rejects answered without meaningful cited prose %p",
  (text) => {
    const events = frame(start) + frame(sources);
    const terminal = {
      ...done,
      sequence: text ? 3 : 2,
      usedSourceNumbers: text ? [1] : [],
    };
    expect(() =>
      parse(events + (text ? frame({ ...delta, text }) : "") + frame(terminal)),
    ).toThrow("STREAM_INVALID");
  },
);
it("requires exactly the emitted citation set, with no unused source numbers", () => {
  const twoSources = {
    ...sources,
    sources: [
      ...sources.sources,
      { ...sources.sources[0], number: 2, bookmarkId: "second" },
    ],
  };
  expect(() =>
    parse(
      frame(start) +
        frame(twoSources) +
        frame(delta) +
        frame({ ...done, usedSourceNumbers: [1, 2] }),
    ),
  ).toThrow("STREAM_INVALID");
  expect(
    parse(
      frame(start) +
        frame(twoSources) +
        frame({ ...delta, text: "Two sources agree [2] [1]. [1] " }) +
        frame({ ...done, usedSourceNumbers: [1, 2] }),
    ),
  ).toHaveLength(4);
});
it("accepts uncited abstention and legitimate error terminals before sources or after attributed prose", () => {
  expect(
    parse(
      frame(start) +
        frame({ ...sources, sources: [] }) +
        frame({
          ...done,
          sequence: 2,
          outcome: "abstained",
          usedSourceNumbers: [],
        }),
    ),
  ).toHaveLength(3);
  expect(
    parse(
      frame(start) +
        frame({
          event: "error",
          runId,
          sequence: 1,
          code: "RESULTS_CHANGED",
          usedSourceNumbers: [],
        }),
    ),
  ).toHaveLength(2);
  expect(
    parse(
      frame(start) +
        frame(sources) +
        frame(delta) +
        frame({ ...done, event: "error", code: "ASK_OUTPUT_LIMIT" }),
    ),
  ).toHaveLength(4);
});
it("aborts around held auth acquisition and never dispatches a foreign-owner fetch", async () => {
  let resolve!: (x: any) => void;
  (supabase.auth.getSession as jest.Mock).mockReturnValue(
    new Promise((r) => (resolve = r)),
  );
  const abort = new AbortController();
  const request = searchClient("owner-a", abort.signal, () => true);
  abort.abort();
  resolve({
    data: { session: { user: { id: "owner-a" }, access_token: "secret" } },
  });
  await expect(request).rejects.toThrow("CANCELLED");
  expect(expoFetch).not.toHaveBeenCalled();
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({
    data: { session: { user: { id: "owner-b" }, access_token: "secret" } },
  });
  await expect(
    searchClient("owner-a", new AbortController().signal, () => true),
  ).rejects.toThrow("AUTH_REQUIRED");
});
it("passes a real AbortSignal to the generated streaming endpoint and cancels the reader on invalid EOF", async () => {
  const cancel = jest.fn(async () => {}),
    releaseLock = jest.fn();
  let reads = 0;
  const client = {
    searchV2AskV2Raw: jest.fn<any, any>(async () => ({
      raw: {
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: {
          getReader: () => ({
            read: async () =>
              reads++
                ? { done: true }
                : { done: false, value: bytes(frame(start) + frame(sources)) },
            cancel,
            releaseLock,
          }),
        },
      },
    })),
  };
  const signal = new AbortController().signal;
  await expect(
    streamAsk(
      client as any,
      {
        runId,
        intent: start.intent,
        dateAnchor: new Date(),
        ownerRevision: "1",
      },
      signal,
      () => {},
    ),
  ).rejects.toBeInstanceOf(SearchFailure);
  expect(client.searchV2AskV2Raw.mock.calls[0][1]).toEqual({ signal });
  expect(cancel).toHaveBeenCalled();
  expect(releaseLock).toHaveBeenCalled();
});

describe("Expo search transport", () => {
  const ask = {
    runId,
    intent: start.intent,
    dateAnchor: new Date(start.dateAnchor),
    ownerRevision: "1",
  };

  beforeEach(() => {
    (expoFetch as jest.Mock).mockReset();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: "owner-a" }, access_token: "secret" } },
    });
  });

  function nativeResponse(status: number, json: () => unknown, headers = {}) {
    return {
      status,
      json: jest.fn(json),
      headers: new Headers(headers),
      clone: jest.fn(() => {
        throw new Error("Not implemented");
      }),
    };
  }

  it("maps a generated Find rejection and permits explicit retry", async () => {
    const response = nativeResponse(
      429,
      async () => ({ code: "RATE_LIMITED", retryAfterSeconds: 8 }),
      { "retry-after": "12" },
    );
    const fetch = expoFetch as jest.Mock;
    fetch.mockResolvedValueOnce(response).mockResolvedValueOnce(
      nativeResponse(200, async () => ({
        intent: start.intent,
        hits: [],
      })),
    );
    const { signal } = new AbortController();
    const client = await searchClient("owner-a", signal, () => true);
    const query = () =>
      client.searchV2Query(
        {
          searchQueryRequestV2: {
            intent: start.intent,
            mode: "hybrid",
            limit: 20,
          },
        },
        { signal },
      );

    await expect(query().catch(searchFailure)).resolves.toMatchObject({
      code: "RATE_LIMITED",
      retryAfter: 12,
    });
    expect(response.clone).not.toHaveBeenCalled();
    expect(response.json).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/search\/v2\/query$/),
      expect.objectContaining({
        method: "POST",
        signal,
        headers: expect.objectContaining({
          Authorization: "Bearer secret",
          "Content-Type": "application/json",
        }),
        body: expect.any(String),
      }),
    );
    await expect(query()).resolves.toMatchObject({ hits: [] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      status: 401,
      json: () => {
        throw new Error("sync read failed");
      },
      code: "AUTH_REQUIRED",
    },
    {
      status: 429,
      json: async () => {
        throw new SyntaxError("invalid JSON");
      },
      code: "RATE_LIMITED",
    },
    { status: 503, json: async () => null, code: "SEARCH_UNAVAILABLE" },
    {
      status: 503,
      json: async () => ({ code: 123 }),
      code: "SEARCH_UNAVAILABLE",
    },
    { status: 504, json: async () => ({}), code: "SEARCH_TIMEOUT" },
  ])(
    "maps HTTP $status to $code when the body provides no code",
    async ({ status, json, code }) => {
      await expect(
        searchFailure({ response: nativeResponse(status, json) }),
      ).resolves.toMatchObject({ code });
    },
  );

  it("uses valid retry seconds from the body if the header is invalid", async () => {
    const response = nativeResponse(
      429,
      async () => ({
        code: "RATE_LIMITED",
        retryAfterSeconds: 8,
      }),
      { "retry-after": "-1" },
    );
    await expect(searchFailure({ response })).resolves.toMatchObject({
      code: "RATE_LIMITED",
      retryAfter: 8,
    });
  });

  it("maps a non-2xx Ask without reading it as SSE", async () => {
    const response = nativeResponse(409, async () => ({
      code: "RESULTS_CHANGED",
    }));
    (expoFetch as jest.Mock).mockResolvedValueOnce(response);
    const { signal } = new AbortController();
    const client = await searchClient("owner-a", signal, () => true);
    const onEvent = jest.fn();

    await expect(
      streamAsk(client, ask, signal, onEvent).catch(searchFailure),
    ).resolves.toMatchObject({ code: "RESULTS_CHANGED" });
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("reads successful Ask responses directly as SSE through the generated client", async () => {
    const response = nativeResponse(
      200,
      () => {
        throw new Error("SSE was read as JSON");
      },
      { "content-type": "text/event-stream" },
    );
    const reader = {
      read: jest
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: bytes(
            frame(start) + frame(sources) + frame(delta) + frame(done),
          ),
        })
        .mockResolvedValueOnce({ done: true }),
      cancel: jest.fn(async () => {}),
      releaseLock: jest.fn(),
    };
    (expoFetch as jest.Mock).mockResolvedValueOnce({
      ...response,
      body: { getReader: () => reader },
    });
    const { signal } = new AbortController();
    const client = await searchClient("owner-a", signal, () => true);
    const onEvent = jest.fn();

    await streamAsk(client, ask, signal, onEvent);
    expect(onEvent.mock.calls.map(([event]) => event.event)).toEqual([
      "start",
      "sources",
      "delta",
      "done",
    ]);
    expect(response.json).not.toHaveBeenCalled();
    expect(response.clone).not.toHaveBeenCalled();
    expect(reader.releaseLock).toHaveBeenCalled();
  });

  it.each(["late chunk", "native rejection"])(
    "classifies an abort while reading with %s",
    async (readResult) => {
      const abort = new AbortController();
      const response = nativeResponse(200, async () => ({}), {
        "content-type": "text/event-stream",
      });
      const reader = {
        read: jest.fn(async () => {
          abort.abort();
          if (readResult === "native rejection")
            throw new Error("Request cancelled");
          return { done: false, value: bytes(frame(start)) };
        }),
        cancel: jest.fn(async () => {}),
        releaseLock: jest.fn(),
      };
      (expoFetch as jest.Mock).mockResolvedValueOnce({
        ...response,
        body: { getReader: () => reader },
      });
      const client = await searchClient("owner-a", abort.signal, () => true);
      const onEvent = jest.fn();

      await expect(
        streamAsk(client, ask, abort.signal, onEvent),
      ).rejects.toMatchObject({ code: "CANCELLED" });
      expect(onEvent).not.toHaveBeenCalled();
      expect(reader.cancel).toHaveBeenCalled();
      expect(reader.releaseLock).toHaveBeenCalled();
    },
  );
});
