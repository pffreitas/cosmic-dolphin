import {
  SearchController,
  type SearchDependencies,
} from "../search-controller";
import { AskDecoder, SearchFailure } from "../search-v2";
import { globalSearchScope, searchHistory } from "../search-history";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SearchPageV2 } from "@cosmic-dolphin/api-client";
jest.mock("../supabase", () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
const intent = { query: "first", scope: globalSearchScope() };
const page = (query = "first", id = "save"): SearchPageV2 => ({
  version: 2,
  requestId: "req",
  intent: { ...intent, query },
  dateAnchor: new Date("2026-12-04"),
  ownerRevision: "1",
  policyVersion: "p",
  coverage: {
    literal: "ok",
    semantic: "ok",
    status: "complete",
    unembeddedSaves: 0,
  },
  hits: [
    {
      bookmarkId: id,
      title: "Article",
      domain: "example.com",
      sourceUrl: "https://example.com",
      savedAt: new Date(),
      updatedAt: new Date(),
      collectionPath: [],
      tags: [],
      isRead: false,
      isArchived: false,
      isPrivateLink: false,
      processingStatus: "completed",
      match: "literal",
      evidence: {
        field: "article",
        origin: "extracted_article",
        text: "First",
        ranges: [],
        sourceVersion: "v",
        evidenceToken: "t",
      },
      displayTruncated: [],
    },
  ],
  returnedCount: 1,
  hasMore: false,
});
function setup() {
  const client = {
    searchV2Capabilities: jest.fn<any, any>(async () => ({
      version: 2,
      find: "ready",
      ask: "ready",
    })),
    searchV2Query: jest.fn<any, any>(async () => page()),
    searchV2Facets: jest.fn<any, any>(async () => ({
      items: [],
      hasMore: false,
      ownerRevision: "1",
    })),
    searchV2Evidence: jest.fn(),
  };
  const deps = {
    client: jest.fn<any, any>(async () => client),
    cache: jest.fn<any, any>(async () => ({
      bookmarks: [],
      cachedAt: "2026-12-03",
    })),
    stream: jest.fn(),
  } as unknown as SearchDependencies;
  return {
    client,
    deps,
    controller: new SearchController("owner", 1, () => true, deps),
  };
}
async function settle() {
  for (let n = 0; n < 12; n++) await Promise.resolve();
}
it("natural blank deletion cancels held Find and rejects its late rows without losing filters", async () => {
  const { controller, client } = setup();
  const scoped = {
    ...intent,
    scope: { ...globalSearchScope(), archive: "archived" as const },
  };
  let release!: (value: SearchPageV2) => void;
  let signal: AbortSignal | undefined;
  client.searchV2Query.mockImplementationOnce((_request, options) => {
    signal = options.signal;
    return new Promise((resolve) => {
      release = resolve;
    });
  });
  controller.draft(scoped.query);
  const finding = controller.find(scoped, false);
  await settle();
  controller.draft("");
  expect(signal?.aborted).toBe(true);
  expect(controller.getSnapshot()).toMatchObject({
    phase: "idle",
    draft: "",
    scope: scoped.scope,
    hits: [],
  });
  expect(controller.getSnapshot().intent).toBeUndefined();
  release({ ...page(), intent: scoped });
  await finding;
  expect(controller.getSnapshot().hits).toEqual([]);
});
it("natural whitespace deletion cancels held Ask and rejects late prose", async () => {
  const { controller, client, deps } = setup();
  const scoped = {
    ...intent,
    scope: { ...globalSearchScope(), archive: "archived" as const },
  };
  client.searchV2Query.mockResolvedValueOnce({ ...page(), intent: scoped });
  controller.draft(scoped.query);
  await controller.find(scoped, false);
  let signal: AbortSignal | undefined;
  let deliver!: (value: any) => void;
  let release!: () => void;
  (deps.stream as jest.Mock).mockImplementation(
    (_client, _request, abort, callback) => {
      signal = abort;
      deliver = callback;
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    },
  );
  const answering = controller.ask();
  await settle();
  const runId = controller.getSnapshot().ask!.runId;
  controller.draft(" \t ");
  expect(signal?.aborted).toBe(true);
  expect(controller.getSnapshot()).toMatchObject({
    phase: "idle",
    draft: "",
    scope: scoped.scope,
    hits: [],
  });
  expect(controller.getSnapshot().ask).toBeUndefined();
  deliver({ event: "delta", runId, sequence: 2, text: "late prose [1]" });
  release();
  await answering;
  expect(controller.getSnapshot().ask).toBeUndefined();
});
it("separates drafts, Apply and committed retrieval, with no automatic Ask", async () => {
  const { controller, client, deps } = setup();
  controller.draft("first");
  await controller.find(intent, false);
  controller.draft("unsent");
  controller.apply({ ...globalSearchScope(), readStatus: "unread" });
  await settle();
  expect(client.searchV2Query.mock.calls.at(-1)?.[0]).toMatchObject({
    searchQueryRequestV2: {
      intent: { query: "first", scope: { readStatus: "unread" } },
    },
  });
  expect(controller.getSnapshot().draft).toBe("unsent");
  expect(deps.stream).not.toHaveBeenCalled();
  await controller.ask();
  expect(deps.stream).not.toHaveBeenCalled();
});
it("fences old completions on same-query Retry and synchronous owner disposal", async () => {
  const { controller, client } = setup();
  let resolve!: (value: SearchPageV2) => void;
  client.searchV2Query.mockImplementationOnce(
    () => new Promise((r) => (resolve = r)),
  );
  const old = controller.find(intent, false);
  await settle();
  const fresh = controller.find(intent, false);
  await fresh;
  resolve(page("first", "stale"));
  await old;
  expect(controller.getSnapshot().hits[0].bookmarkId).toBe("save");
  client.searchV2Query.mockImplementationOnce(
    () => new Promise((r) => (resolve = r)),
  );
  const pending = controller.find(intent, false);
  await settle();
  controller.dispose();
  resolve(page());
  await pending;
  expect(controller.getSnapshot().hits).toEqual([]);
  expect(controller.getSnapshot().draft).toBe("");
});
it("retains rows on page error and retries the same cursor, then offers changed-corpus refresh", async () => {
  const { controller, client } = setup();
  client.searchV2Query.mockResolvedValueOnce({
    ...page(),
    hasMore: true,
    nextCursor: "cursor",
  });
  await controller.find(intent, false);
  client.searchV2Query.mockRejectedValueOnce(
    new SearchFailure("SEARCH_UNAVAILABLE"),
  );
  await controller.more();
  expect(controller.getSnapshot().hits).toHaveLength(1);
  client.searchV2Query.mockResolvedValueOnce({
    ...page("first", "two"),
    ownerRevision: "2",
  });
  await controller.more();
  expect(client.searchV2Query.mock.calls.at(-1)?.[0]).toMatchObject({
    searchQueryRequestV2: { cursor: "cursor" },
  });
  expect(controller.getSnapshot().error).toBe("RESULTS_CHANGED");
  expect(controller.getSnapshot().hits).toHaveLength(1);
});
it("stops and rejects late run chunks, keeps state/place for reader return, and never retries paid work automatically", async () => {
  const { controller, deps } = setup();
  await controller.find(intent, false);
  let deliver!: (value: any) => void;
  let release!: (value?: unknown) => void;
  (deps.stream as jest.Mock).mockImplementation(
    (_client, _request, _signal, callback) => {
      deliver = callback;
      return new Promise((r) => (release = r));
    },
  );
  controller.draft("first");
  const running = controller.ask();
  await settle();
  const runId = controller.getSnapshot().ask!.runId;
  deliver({ event: "sources", runId, sequence: 1, sources: [] });
  controller.place(500);
  controller.stop();
  deliver({ event: "delta", runId, sequence: 2, text: "late [1]" });
  release();
  await running;
  expect(controller.getSnapshot().ask?.text).toBe("");
  expect(controller.getSnapshot().ask?.phase).toBe("stopped");
  expect(controller.getSnapshot().scrollOffset).toBe(500);
  expect(controller.getSnapshot().intent).toEqual(intent);
  expect(deps.stream).toHaveBeenCalledTimes(1);
});
it("labels a contradictory decoded terminal incomplete and retains its earlier attributed prose", async () => {
  const { controller, deps } = setup();
  await controller.find(intent, false);
  controller.draft(intent.query);
  (deps.stream as jest.Mock).mockImplementation(
    async (_client, request, _signal, callback) => {
      const decoder = new AskDecoder(request.runId, callback);
      const events = [
        {
          event: "start",
          intent,
          dateAnchor: page().dateAnchor.toISOString(),
          ownerRevision: "1",
          policyVersion: "p",
          coverage: page().coverage,
        },
        {
          event: "sources",
          sources: [
            {
              number: 1,
              bookmarkId: "save",
              title: "Article",
              domain: "example.com",
              passages: [page().hits[0].evidence],
            },
          ],
        },
        { event: "delta", text: "Earlier attributed prose [1]. " },
        { event: "done", outcome: "answered", usedSourceNumbers: [] },
      ];
      events.forEach((event, sequence) =>
        decoder.push(
          new TextEncoder().encode(
            `event: ${event.event}\ndata: ${JSON.stringify({ ...event, runId: request.runId, sequence })}\n\n`,
          ),
        ),
      );
      decoder.end();
    },
  );
  await controller.ask();
  expect(controller.getSnapshot().ask).toMatchObject({
    phase: "error",
    error: "STREAM_INVALID",
    text: "Earlier attributed prose [1]. ",
    sources: [{ number: 1, bookmarkId: "save" }],
  });
});
it("uses only capability404 for unsupported-version cached fallback and preserves filters", async () => {
  const { controller, client, deps } = setup();
  client.searchV2Capabilities.mockRejectedValueOnce({
    response: { status: 404 },
  });
  await controller.find(
    { ...intent, scope: { ...intent.scope, readStatus: "unread" } },
    false,
  );
  expect(controller.getSnapshot().offline).toBeDefined();
  expect(controller.getSnapshot().scope.readStatus).toBe("unread");
  expect(deps.cache).toHaveBeenCalledWith("owner");
  client.searchV2Capabilities.mockRejectedValueOnce(
    new SearchFailure("CAPABILITY_UNAVAILABLE"),
  );
  await controller.find(intent, false);
  expect(controller.getSnapshot().phase).toBe("error");
  expect(controller.getSnapshot().offline).toBeUndefined();
});
it("pages all owner-wide facet choices and rejects stale preview tokens without displaying their quote", async () => {
  const { controller, client } = setup();
  client.searchV2Facets
    .mockResolvedValueOnce({
      items: [{ id: "a", label: "Child", path: ["Parent A", "Child"] }],
      hasMore: true,
      nextCursor: "more",
      ownerRevision: "1",
    })
    .mockResolvedValueOnce({
      items: [{ id: "b", label: "Child", path: ["Parent B", "Child"] }],
      hasMore: false,
      ownerRevision: "1",
    });
  await controller.loadFacets();
  expect(controller.getSnapshot().facets.collections).toHaveLength(2);
  client.searchV2Evidence.mockRejectedValueOnce(
    new SearchFailure("EVIDENCE_CHANGED"),
  );
  await controller.preview("save", "title", "domain", page().hits[0].evidence);
  expect(controller.getSnapshot().preview).toMatchObject({
    phase: "error",
    error: "EVIDENCE_CHANGED",
  });
  expect(controller.getSnapshot().preview?.evidence).toBeUndefined();
  controller.retryPreview();
  expect(client.searchV2Evidence).toHaveBeenCalledTimes(1);
});
it("hides all recents during failed removal, keeps Find usable and binds deletion Retry to its owner", async () => {
  const { deps } = setup();
  const owner = "controller-history-removal";
  let current = true;
  const controller = new SearchController(owner, 1, () => current, deps);
  await searchHistory.commit(owner, intent, () => true);
  await searchHistory.commit(
    owner,
    { ...intent, query: "other recent" },
    () => true,
  );
  await controller.loadHistory();
  expect(controller.getSnapshot().recents).toHaveLength(2);
  const getItem = AsyncStorage.getItem as jest.Mock;
  const implementation = getItem.getMockImplementation()!;
  getItem.mockRejectedValueOnce(new Error("read failed"));
  const removing = controller.removeHistory(intent);
  expect(controller.getSnapshot().recents).toEqual([]);
  await removing;
  getItem.mockImplementation(implementation);
  expect(controller.getSnapshot().historyError).toBe(
    "Recent searches could not be erased from this device.",
  );
  await controller.find(intent, false);
  expect(controller.getSnapshot().phase).toBe("ready");
  await controller.purgeHistory();
  expect(controller.getSnapshot().historyError).toBeUndefined();
  expect(await searchHistory.load(owner)).toEqual([]);
  await searchHistory.commit(owner, intent, () => true);
  current = false;
  await controller.purgeHistory();
  expect(await searchHistory.load(owner)).toHaveLength(1);
});
it.each(["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"])(
  "quarantines %s tokens through row/source reopening until a cursor-free Find",
  async (code) => {
    const { controller, client, deps } = setup();
    const scoped = {
      ...intent,
      scope: { ...intent.scope, archive: "archived" as const },
    };
    client.searchV2Query.mockResolvedValueOnce({
      ...page(),
      intent: scoped,
      hasMore: true,
      nextCursor: "old-cursor",
    });
    await controller.find(scoped, false);
    controller.draft(scoped.query);
    const evidence = page().hits[0].evidence;
    (deps.stream as jest.Mock).mockImplementation(
      async (_client, request, _signal, callback) => {
        callback({
          event: "sources",
          runId: request.runId,
          sequence: 1,
          sources: [
            {
              number: 1,
              bookmarkId: "save",
              title: "Old source",
              domain: "example.com",
              passages: [evidence],
            },
            {
              number: 2,
              bookmarkId: "other-save",
              title: "Other source",
              domain: "example.com",
              passages: [{ ...evidence, evidenceToken: "other-token" }],
            },
          ],
        });
        callback({
          event: "delta",
          runId: request.runId,
          sequence: 2,
          text: "Old attributed prose [1] [2]. ",
        });
        callback({
          event: "done",
          runId: request.runId,
          sequence: 3,
          outcome: "answered",
          usedSourceNumbers: [1, 2],
        });
      },
    );
    await controller.ask();
    client.searchV2Evidence.mockRejectedValueOnce(new SearchFailure(code));
    await controller.preview("save", "Old source", "example.com", evidence);
    expect(controller.getSnapshot().ask).toMatchObject({
      text: "Old attributed prose [1] [2]. ",
      sources: [
        { number: 1, bookmarkId: "save", passages: [] },
        {
          number: 2,
          bookmarkId: "other-save",
          passages: [{ evidenceToken: "other-token" }],
        },
      ],
    });
    controller.closePreview();
    await controller.preview("save", "Article", "example.com", evidence);
    controller.retryPreview();
    expect(client.searchV2Evidence).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().preview?.evidence).toBeUndefined();
    await controller.ask();
    expect(controller.getSnapshot().ask?.sources[0]).toMatchObject({
      number: 1,
      bookmarkId: "save",
      passages: [],
    });
    controller.draft("unsent next query");
    const refreshed = {
      ...page(),
      intent: scoped,
      ownerRevision: "2",
      dateAnchor: new Date("2026-12-05"),
      hits: [
        {
          ...page().hits[0],
          evidence: {
            ...evidence,
            text: "Fresh quote",
            evidenceToken: "fresh-token",
            sourceVersion: "v2",
          },
        },
      ],
    };
    client.searchV2Query.mockResolvedValueOnce(refreshed);
    controller.retry();
    await settle();
    const request =
      client.searchV2Query.mock.calls.at(-1)?.[0].searchQueryRequestV2;
    expect(request.intent).toEqual(scoped);
    expect(request.cursor).toBeUndefined();
    expect(controller.getSnapshot()).toMatchObject({
      draft: "unsent next query",
      scope: scoped.scope,
      page: refreshed,
    });
    expect(controller.getSnapshot().preview).toBeUndefined();
    expect(controller.getSnapshot().ask).toBeUndefined();
    client.searchV2Evidence.mockResolvedValueOnce({
      bookmarkId: "save",
      title: "Article",
      domain: "example.com",
      evidence: refreshed.hits[0].evidence,
    });
    await controller.preview(
      "save",
      "Article",
      "example.com",
      refreshed.hits[0].evidence,
    );
    expect(client.searchV2Evidence.mock.calls.at(-1)?.[0]).toEqual({
      searchV2EvidenceRequest: { evidenceToken: "fresh-token" },
    });
  },
);
it("allows transient evidence retry and fences a late rejected token after intent change", async () => {
  const { controller, client } = setup();
  await controller.find(intent, false);
  const evidence = page().hits[0].evidence;
  client.searchV2Evidence.mockRejectedValueOnce(
    new SearchFailure("SEARCH_UNAVAILABLE"),
  );
  await controller.preview("save", "Article", "example.com", evidence);
  client.searchV2Evidence.mockResolvedValueOnce({
    bookmarkId: "save",
    title: "Article",
    domain: "example.com",
    evidence,
  });
  controller.retryPreview();
  await settle();
  expect(client.searchV2Evidence).toHaveBeenCalledTimes(2);
  expect(controller.getSnapshot().preview?.evidence).toEqual(evidence);
  let reject!: (error: Error) => void;
  client.searchV2Evidence.mockImplementationOnce(
    () =>
      new Promise((_resolve, failed) => {
        reject = failed;
      }),
  );
  const pending = controller.preview(
    "save",
    "Article",
    "example.com",
    evidence,
  );
  await settle();
  client.searchV2Query.mockResolvedValueOnce({
    ...page("second"),
    intent: { ...intent, query: "second" },
  });
  await controller.find({ ...intent, query: "second" }, false);
  reject(new SearchFailure("EVIDENCE_CHANGED"));
  await pending;
  expect(controller.getSnapshot().rejectedEvidenceTokens.size).toBe(0);
  expect(controller.getSnapshot().preview).toBeUndefined();
  client.searchV2Evidence.mockResolvedValueOnce({
    bookmarkId: "save",
    title: "Article",
    domain: "example.com",
    evidence,
  });
  await controller.preview("save", "Article", "example.com", evidence);
  expect(controller.getSnapshot().preview?.phase).toBe("ready");
});

describe("filter count preview", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("resets on authentication loss while checking a pending scope", async () => {
    const { controller, client } = setup();
    await controller.find(intent, false);
    client.searchV2Query.mockRejectedValueOnce(
      new SearchFailure("AUTH_REQUIRED"),
    );
    controller.previewFilterCount({ ...intent.scope, tag: "private" });
    await jest.advanceTimersByTimeAsync(350);
    expect(controller.getSnapshot()).toMatchObject({
      phase: "auth",
      hits: [],
      draft: "",
      recents: [],
    });
    expect(controller.getSnapshot().intent).toBeUndefined();
  });

  it("debounces pending scopes and leaves the draft, results and history alone", async () => {
    const { controller, client } = setup();
    controller.previewFilterCount(intent.scope);
    await controller.find(intent, false);
    controller.draft("an unsent change");
    const before = controller.getSnapshot();
    controller.previewFilterCount(intent.scope);
    expect(controller.getSnapshot().filterCount).toBe(1);
    const scope = { ...intent.scope, readStatus: "read" as const };
    controller.previewFilterCount({ ...scope, tag: "one" });
    controller.previewFilterCount(scope);
    expect(client.searchV2Query).toHaveBeenCalledTimes(1);
    client.searchV2Query.mockResolvedValueOnce({
      ...page(),
      intent: { ...intent, scope },
      hits: [],
      returnedCount: 0,
    });
    await jest.advanceTimersByTimeAsync(350);
    expect(client.searchV2Query).toHaveBeenCalledTimes(2);
    expect(
      client.searchV2Query.mock.calls[1][0].searchQueryRequestV2.intent,
    ).toEqual({ ...intent, scope });
    expect(controller.getSnapshot()).toEqual({ ...before, filterCount: 0 });
    controller.previewFilterCount();
    expect(controller.getSnapshot().filterCount).toBeUndefined();
  });

  it("rejects late responses after cancellation and omits partial counts", async () => {
    const { controller, client } = setup();
    await controller.find(intent, false);
    const scope = { ...intent.scope, tag: "one" };
    const result = { ...page(), intent: { ...intent, scope } };
    let release!: (value: SearchPageV2) => void;
    client.searchV2Query.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    controller.previewFilterCount(scope);
    await jest.advanceTimersByTimeAsync(350);
    controller.previewFilterCount();
    expect(client.searchV2Query.mock.calls[1][1].signal.aborted).toBe(true);
    release(result);
    await settle();
    expect(controller.getSnapshot().filterCount).toBeUndefined();
    client.searchV2Query.mockResolvedValueOnce({ ...result, hasMore: true });
    controller.previewFilterCount(scope);
    await jest.advanceTimersByTimeAsync(350);
    expect(controller.getSnapshot().filterCount).toBeUndefined();
    controller.previewFilterCount(scope);
    controller.dispose();
    await jest.advanceTimersByTimeAsync(350);
    expect(client.searchV2Query).toHaveBeenCalledTimes(3);
  });
});

it("keeps an answer citation separate from result previews across retries", async () => {
  const { controller, client } = setup();
  const row = page().hits[0];
  client.searchV2Evidence
    .mockRejectedValueOnce(new SearchFailure("SEARCH_UNAVAILABLE"))
    .mockResolvedValueOnce(row);
  await controller.preview(
    row.bookmarkId,
    row.title,
    row.domain,
    row.evidence,
    "answer",
  );
  expect(controller.getSnapshot().preview).toMatchObject({
    origin: "answer",
    phase: "error",
  });
  controller.retryPreview();
  await settle();
  expect(controller.getSnapshot().preview).toMatchObject({
    origin: "answer",
    phase: "ready",
  });
});

it("fetches only a small collection sample on entry and loads the full vocabulary on demand", async () => {
  const { controller, client } = setup();
  const collection = { id: "id", label: "Design" };
  client.searchV2Facets.mockResolvedValueOnce({
    items: [collection],
    hasMore: true,
    nextCursor: "more",
    ownerRevision: "1",
  });
  await controller.loadFacets("suggestions");
  expect(client.searchV2Facets).toHaveBeenCalledTimes(1);
  expect(client.searchV2Facets.mock.calls[0][0]).toMatchObject({
    kind: "collections",
    limit: 3,
  });
  expect(controller.getSnapshot().facets.collections).toEqual([collection]);
  await controller.loadFacets();
  expect(
    client.searchV2Facets.mock.calls.map(([request]) => request.kind),
  ).toEqual(["collections", "collections", "tags"]);
  expect(client.searchV2Query).not.toHaveBeenCalled();
});
