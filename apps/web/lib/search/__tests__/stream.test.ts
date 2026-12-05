import { describe, expect, it } from "vitest";
import { readAskStream } from "../stream";
const runId = "10000000-0000-4000-8000-000000000001";
const events = [
  {
    event: "start",
    runId,
    sequence: 0,
    intent: {
      query: "idea",
      scope: { readStatus: "all", dateRange: "any", archive: "all" },
    },
    dateAnchor: "2026-12-04T00:00:00Z",
    ownerRevision: "1",
    policyVersion: "1",
    coverage: {
      literal: "ok",
      semantic: "ok",
      status: "complete",
      unembeddedSaves: 0,
    },
  },
  {
    event: "sources",
    runId,
    sequence: 1,
    sources: [
      {
        number: 1,
        bookmarkId: "save",
        title: "The idea",
        domain: "example.com",
        passages: [
          {
            field: "article",
            origin: "pasted_article",
            text: "café 💡 idea",
            ranges: [],
            sourceVersion: "version",
            evidenceToken: "token",
          },
        ],
      },
    ],
  },
  { event: "delta", runId, sequence: 2, text: "A café idea 💡 [1]. " },
  {
    event: "done",
    runId,
    sequence: 3,
    outcome: "answered",
    usedSourceNumbers: [1],
  },
];
const frame = (v: object, eol = "\n") =>
  `event: ${(v as { event: string }).event}${eol}data: ${JSON.stringify(v)}${eol}${eol}`;
const stream = (text: string, chunk = 1) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const bytes = new TextEncoder().encode(text);
      for (let i = 0; i < bytes.length; i += chunk)
        controller.enqueue(bytes.slice(i, i + chunk));
      controller.close();
    },
  });
describe("Ask framing and immutable source identity", () => {
  it.each(["\n", "\r\n"])(
    "decodes fragmented UTF-8 and complete %j multiline frames",
    async (eol) => {
      const wire = events
        .map((v, i) =>
          i === 0
            ? `: heartbeat${eol}${eol}event: start${eol}data: {${eol}data: ${JSON.stringify(v).slice(1)}${eol}${eol}`
            : frame(v, eol),
        )
        .join("");
      const received: unknown[] = [];
      await readAskStream(
        stream(wire),
        runId,
        new AbortController().signal,
        (e) => received.push(e),
      );
      expect(received).toHaveLength(4);
      expect(received[2]).toMatchObject({ text: "A café idea 💡 [1]. " });
    },
  );
  it.each([
    "missing delimiter",
    "EOF",
    "sequence gap",
    "foreign run",
    "unknown event",
    "invalid citation",
    "changed sources",
    "trailing event",
  ])("classifies %s as STREAM_INVALID", async (kind) => {
    const copy = JSON.parse(JSON.stringify(events));
    if (kind === "EOF") copy.pop();
    if (kind === "sequence gap") copy[2].sequence = 9;
    if (kind === "foreign run") copy[2].runId = "foreign";
    if (kind === "unknown event") copy[2].event = "noise";
    if (kind === "invalid citation") copy[2].text = "Invalid [9].";
    if (kind === "changed sources")
      copy.splice(2, 0, { ...copy[1], sequence: 2 });
    if (kind === "trailing event") copy.push(copy[3]);
    let text = copy.map((v: object) => frame(v)).join("");
    if (kind === "missing delimiter") text = text.slice(0, -2);
    await expect(
      readAskStream(
        stream(text, 13),
        runId,
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
  });
  it.each([
    "missing emitted citation",
    "unused terminal source",
    "duplicate terminal citation",
    "empty answered",
    "citation-only answered",
    "abstained after prose",
    "error missing emitted citation",
    "error unused terminal source",
    "error duplicate terminal citation",
  ])(
    "rejects %s accounting without admitting the contradictory terminal",
    async (kind) => {
      const copy = structuredClone(events);
      const source = copy[1].sources![0];
      copy[1].sources!.push({ ...source, number: 2, bookmarkId: "save-2" });
      if (
        kind === "missing emitted citation" ||
        kind === "error missing emitted citation"
      )
        copy[3].usedSourceNumbers = [];
      if (
        kind === "unused terminal source" ||
        kind === "error unused terminal source"
      )
        copy[3].usedSourceNumbers = [1, 2];
      if (
        kind === "duplicate terminal citation" ||
        kind === "error duplicate terminal citation"
      )
        copy[3].usedSourceNumbers = [1, 1];
      if (kind === "abstained after prose") copy[3].outcome = "abstained";
      if (kind === "citation-only answered") copy[2].text = "[1]. ...";
      if (kind === "empty answered") {
        copy.splice(2, 1);
        copy[2].sequence = 2;
        copy[2].usedSourceNumbers = [];
      }
      const wire = copy
        .map((event) =>
          frame(
            kind.startsWith("error") && event.event === "done"
              ? { ...event, event: "error", code: "ASK_OUTPUT_LIMIT" }
              : event,
          ),
        )
        .join("");
      const received: string[] = [];
      await expect(
        readAskStream(
          stream(wire, 13),
          runId,
          new AbortController().signal,
          (event) => received.push(event.event),
        ),
      ).rejects.toMatchObject({ code: "STREAM_INVALID" });
      expect(received).not.toContain("done");
      expect(received).not.toContain("error");
      if (kind !== "empty answered" && kind !== "citation-only answered")
        expect(received).toContain("delta");
    },
  );
  it("accepts exact citation sets across repeated markers and unordered accounting", async () => {
    const copy = structuredClone(events);
    copy[1].sources!.push({
      ...copy[1].sources![0],
      number: 2,
      bookmarkId: "save-2",
    });
    copy[2].text = "First claim [1][1].";
    copy[3].usedSourceNumbers = [2, 1];
    copy[3].sequence = 4;
    copy.splice(3, 0, {
      event: "delta",
      runId,
      sequence: 3,
      text: "Another claim [2].",
    });
    await expect(
      readAskStream(
        stream(copy.map((event) => frame(event)).join("")),
        runId,
        new AbortController().signal,
        () => {},
      ),
    ).resolves.toBeUndefined();
  });
  it.each(["abstained", "error before sources", "error after prose"])(
    "accepts legitimate %s",
    async (kind) => {
      const terminal = {
        event: "error",
        runId,
        sequence: 1,
        code: "RESULTS_CHANGED",
        usedSourceNumbers: [],
      };
      const copy =
        kind === "abstained"
          ? [
              events[0],
              { ...events[1], sources: [] },
              {
                ...events[3],
                sequence: 2,
                outcome: "abstained",
                usedSourceNumbers: [],
              },
            ]
          : kind === "error before sources"
            ? [events[0], terminal]
            : [
                ...events.slice(0, 3),
                { ...terminal, sequence: 3, usedSourceNumbers: [1] },
              ];
      await expect(
        readAskStream(
          stream(copy.map((event) => frame(event)).join("")),
          runId,
          new AbortController().signal,
          () => {},
        ),
      ).resolves.toBeUndefined();
    },
  );
  it("rejects malformed UTF-8 and oversized frames", async () => {
    const bad = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([0xc3, 0x28]));
        c.close();
      },
    });
    await expect(
      readAskStream(bad, runId, new AbortController().signal, () => {}),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
    await expect(
      readAskStream(
        stream(`:${"x".repeat(128 * 1024)}\n\n`, 8192),
        runId,
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
  });
  it("propagates deliberate cancellation to a held reader", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
    });
    const c = new AbortController();
    const reading = readAskStream(body, runId, c.signal, () => {});
    c.abort();
    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
    expect(cancelled).toBe(true);
  });
});
