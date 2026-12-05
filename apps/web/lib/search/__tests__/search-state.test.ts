import { describe, expect, it, vi } from "vitest";
import type { SearchPageV2 } from "@cosmic-dolphin/api-client";
import { SearchSession } from "../session";
import { GLOBAL_SCOPE } from "../intent";
import { SearchHistory } from "../history";
import { readAskStream, SearchFailure } from "../stream";
vi.mock("@/lib/api/search-client", () => ({ SearchClientAPI: {} }));
const ownerA = "10000000-0000-4000-8000-000000000001",
  ownerB = "10000000-0000-4000-8000-000000000002";
const intent = { query: "saved idea", scope: { ...GLOBAL_SCOPE } };
const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
};
const page = (query = "saved idea", id = "save"): SearchPageV2 => ({
  version: 2,
  requestId: "request",
  intent: { query, scope: { ...GLOBAL_SCOPE } },
  dateAnchor: new Date("2026-12-04T00:00:00Z"),
  ownerRevision: "1",
  policyVersion: "1",
  coverage: {
    literal: "ok",
    semantic: "ok",
    status: "complete",
    unembeddedSaves: 0,
  },
  hits: [
    {
      bookmarkId: id,
      title: "Saved idea",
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
      displayTruncated: [],
      evidence: {
        field: "article",
        origin: "extracted_article",
        text: "saved idea",
        ranges: [],
        sourceVersion: "version",
        evidenceToken: "token",
      },
    },
  ],
  returnedCount: 1,
  hasMore: false,
});
function setup() {
  const api = {
    query: vi.fn().mockResolvedValue(page()),
    capabilities: vi.fn().mockResolvedValue({ ask: "ready", find: "ready" }),
    ask: vi.fn().mockResolvedValue(undefined),
    facets: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
    evidence: vi.fn(),
  };
  const session = new SearchSession(memory(), api as never);
  session.setOwner(ownerA, "signed-in");
  return { api, session };
}
const deferred = <T>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { resolve, promise };
};
describe("Search ownership and deliberate intent", () => {
  it("clears all private state synchronously and rejects held A completions after B", async () => {
    const { api, session } = setup(),
      held = deferred<SearchPageV2>();
    api.query.mockReturnValueOnce(held.promise);
    session.setDraft("saved idea");
    const find = session.find();
    session.openFilters();
    const authority = api.query.mock.calls[0][0];
    session.setOwner(ownerB, "signed-in");
    expect(session.getSnapshot()).toMatchObject({
      draft: "",
      rows: [],
      scope: GLOBAL_SCOPE,
    });
    expect(session.getSnapshot().answer).toBeUndefined();
    expect(session.getSnapshot().preview).toBeUndefined();
    expect(session.getSnapshot().filterDraft).toBeUndefined();
    expect(authority.current()).toBe(false);
    expect(authority.signal.aborted).toBe(true);
    held.resolve(page());
    await find;
    expect(session.getSnapshot().rows).toEqual([]);
  });
  it("keeps an unsent draft on Apply and Refresh, disables Ask for that draft", async () => {
    const { api, session } = setup();
    await session.find(intent);
    session.setDraft("unsent words");
    session.openFilters();
    session.editFilters({ ...GLOBAL_SCOPE, archive: "archived" });
    api.query.mockResolvedValueOnce({
      ...page(),
      intent: { ...intent, scope: { ...GLOBAL_SCOPE, archive: "archived" } },
    });
    session.applyFilters();
    await Promise.resolve();
    await Promise.resolve();
    expect(session.getSnapshot().draft).toBe("unsent words");
    expect(api.query.mock.calls.at(-1)?.[1]).toEqual({
      ...intent,
      scope: { ...GLOBAL_SCOPE, archive: "archived" },
    });
    await session.ask();
    expect(api.ask).not.toHaveBeenCalled();
    await session.refresh();
    expect(session.getSnapshot().draft).toBe("unsent words");
  });
  it("never auto-Asks, retries create attempts, clear keeps deliberate filters", async () => {
    const { session, api } = setup();
    await session.find(intent);
    expect(api.ask).not.toHaveBeenCalled();
    const old = session.getSnapshot().attempt;
    await session.refresh();
    expect(session.getSnapshot().attempt).toBeGreaterThan(old);
    session.openFilters();
    session.editFilters({ ...GLOBAL_SCOPE, readStatus: "read" });
    session.applyFilters();
    session.clear();
    expect(session.getSnapshot()).toMatchObject({
      phase: "idle",
      rows: [],
      scope: { ...GLOBAL_SCOPE, readStatus: "read" },
    });
  });
  it("retains only same-intent offline rows and never auto-retries on reconnect", async () => {
    const { session, api } = setup();
    await session.find(intent);
    session.setOnline(false);
    expect(session.getSnapshot().rows).toHaveLength(1);
    await session.find({ ...intent, query: "another" });
    expect(session.getSnapshot().rows).toEqual([]);
    const calls = api.query.mock.calls.length;
    session.setOnline(true);
    expect(api.query).toHaveBeenCalledTimes(calls);
  });
  it("keeps earlier rows for failed continuation and retries that cursor", async () => {
    const { session, api } = setup();
    api.query.mockResolvedValueOnce({
      ...page(),
      hasMore: true,
      nextCursor: "next",
    });
    await session.find(intent);
    api.query.mockRejectedValueOnce(new SearchFailure("SEARCH_UNAVAILABLE"));
    await session.more();
    expect(session.getSnapshot().rows).toHaveLength(1);
    api.query.mockResolvedValueOnce(page("saved idea", "save2"));
    await session.more();
    expect(api.query.mock.calls.at(-1)?.[2]).toBe("next");
    expect(session.getSnapshot().rows).toHaveLength(2);
  });
  it("removes a rejected quote and Refresh preserves draft while closing old evidence", async () => {
    const { session, api } = setup();
    await session.find(intent);
    const hit = session.getSnapshot().rows[0];
    api.evidence.mockRejectedValueOnce(new SearchFailure("EVIDENCE_CHANGED"));
    await session.preview(hit.bookmarkId, hit.title, hit.domain, hit.evidence);
    expect(session.getSnapshot().preview).toMatchObject({ phase: "changed" });
    expect(session.getSnapshot().preview?.evidence).toBeUndefined();
    await session.preview(hit.bookmarkId, hit.title, hit.domain, hit.evidence);
    expect(api.evidence).toHaveBeenCalledTimes(1);
    session.setDraft("unsent");
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({
      draft: "unsent",
      preview: undefined,
      answer: undefined,
    });
  });
  it("restores deliberate scope and loaded rows on reader Back without restarting Ask", async () => {
    const { session, api } = setup();
    session.enterRoute("route-a", "");
    await session.find(intent);
    session.leaveRoute(300);
    session.enterRoute("fresh-b", "");
    expect(session.getSnapshot().rows).toEqual([]);
    session.leaveRoute(0);
    session.enterRoute("route-a", "");
    expect(session.getSnapshot().rows).toHaveLength(1);
    expect(session.getSnapshot().intent).toEqual(intent);
    expect(api.query).toHaveBeenCalledTimes(1);
    expect(api.ask).not.toHaveBeenCalled();
  });
  it("starts fresh header entry idle after an answer and keeps blank Apply from searching the old query", async () => {
    const { session, api } = setup();
    session.enterRoute("answered-route", "");
    await session.find(intent);
    api.ask.mockImplementationOnce(async (_authority, request, accept) => {
      accept({
        event: "delta",
        runId: request.runId,
        sequence: 0,
        text: "An original idea [1].",
      });
      accept({
        event: "done",
        runId: request.runId,
        sequence: 1,
        outcome: "answered",
        usedSourceNumbers: [1],
      });
    });
    await session.ask();
    expect(session.getSnapshot().answer?.phase).toBe("answered");
    session.leaveRoute(300);
    session.enterRoute("fresh-header", "");
    expect(session.getSnapshot()).toMatchObject({
      draft: "",
      phase: "idle",
      scope: GLOBAL_SCOPE,
      rows: [],
    });
    for (const key of [
      "intent",
      "page",
      "answer",
      "preview",
      "error",
      "validation",
      "retryAfter",
      "moreFailed",
      "rejectedTokens",
      "filterDraft",
    ] as const)
      expect(session.getSnapshot()[key]).toBeUndefined();
    session.openFilters();
    session.editFilters({ ...GLOBAL_SCOPE, archive: "archived" });
    session.applyFilters();
    await Promise.resolve();
    expect(session.getSnapshot()).toMatchObject({
      draft: "",
      phase: "idle",
      scope: { ...GLOBAL_SCOPE, archive: "archived" },
    });
    expect(api.query).toHaveBeenCalledTimes(1);
    session.leaveRoute(0);
    session.enterRoute("answered-route", "");
    expect(session.getSnapshot().intent).toEqual(intent);
    expect(session.getSnapshot().rows).toHaveLength(1);
    expect(session.getSnapshot().answer).toMatchObject({
      phase: "answered",
      text: "An original idea [1].",
    });
    expect(api.query).toHaveBeenCalledTimes(1);
    expect(api.ask).toHaveBeenCalledTimes(1);
  });
  it("loads all owner-wide facet pages independently of hits", async () => {
    const { session, api } = setup();
    api.facets
      .mockResolvedValueOnce({
        items: [{ id: "parent", label: "Reading", path: ["Reading"] }],
        hasMore: true,
        nextCursor: "next",
      })
      .mockResolvedValueOnce({
        items: [{ id: "child", label: "Notes", path: ["Reading", "Notes"] }],
        hasMore: false,
      });
    await session.loadFacets();
    expect(session.getSnapshot().facets.collections).toHaveLength(2);
    expect(api.facets.mock.calls[1].slice(1)).toEqual(["collections", "next"]);
  });
});
describe("Find and Ask failure classification", () => {
  it("retains limited zero as successful limited coverage, never converts it to failure or complete", async () => {
    const { session, api } = setup();
    api.query.mockResolvedValueOnce({
      ...page(),
      hits: [],
      returnedCount: 0,
      coverage: {
        literal: "failed",
        semantic: "ok",
        status: "limited",
        unembeddedSaves: 1,
      },
    });
    await session.find(intent);
    expect(session.getSnapshot()).toMatchObject({
      phase: "ready",
      rows: [],
      page: { coverage: { status: "limited", literal: "failed" } },
    });
  });
  it("keeps explicit Ask on loaded scope and classifies terminal error without paid retry", async () => {
    const { session, api } = setup();
    await session.find(intent);
    api.ask.mockImplementationOnce(async (_authority, request, accept) => {
      accept({
        event: "error",
        runId: request.runId,
        sequence: 0,
        code: "ASK_OUTPUT_LIMIT",
        usedSourceNumbers: [],
      });
    });
    await session.ask();
    expect(api.ask).toHaveBeenCalledTimes(1);
    expect(api.ask.mock.calls[0][1]).toMatchObject({
      intent,
      dateAnchor: page().dateAnchor,
      ownerRevision: "1",
    });
    expect(session.getSnapshot().answer).toMatchObject({
      phase: "error",
      code: "ASK_OUTPUT_LIMIT",
    });
  });
  it("retains attributed prose as incomplete when the actual decoder rejects terminal accounting", async () => {
    const { session, api } = setup();
    await session.find(intent);
    api.ask.mockImplementationOnce(async (authority, request, accept) => {
      const wire = [
        {
          event: "start",
          ...request,
          sequence: 0,
          policyVersion: "1",
          coverage: page().coverage,
        },
        {
          event: "sources",
          runId: request.runId,
          sequence: 1,
          sources: [
            {
              number: 1,
              bookmarkId: "save",
              title: "Saved idea",
              domain: "example.com",
              passages: [page().hits[0].evidence],
            },
          ],
        },
        {
          event: "delta",
          runId: request.runId,
          sequence: 2,
          text: "An original idea [1].",
        },
        {
          event: "done",
          runId: request.runId,
          sequence: 3,
          outcome: "answered",
          usedSourceNumbers: [],
        },
      ]
        .map(
          (event) =>
            `event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`,
        )
        .join("");
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(wire));
          controller.close();
        },
      });
      await readAskStream(body, request.runId, authority.signal, accept);
    });
    await session.ask();
    expect(session.getSnapshot().answer).toMatchObject({
      text: "An original idea [1].",
      phase: "error",
      code: "STREAM_INVALID",
      sources: [{ number: 1, title: "Saved idea" }],
    });
    expect(api.ask).toHaveBeenCalledTimes(1);
  });
  it("rejects late Ask output after Clear and keeps a stopped answer inspectable", async () => {
    const { session, api } = setup();
    await session.find(intent);
    const held = deferred<void>();
    let accept: ((event: unknown) => void) | undefined;
    api.ask.mockImplementationOnce(async (_a, _r, receive) => {
      accept = receive;
      await held.promise;
    });
    const asking = session.ask();
    session.stopAsk();
    expect(session.getSnapshot().answer?.phase).toBe("stopped");
    session.clear();
    accept?.({ event: "delta", runId: "old", sequence: 0, text: "late [1]" });
    held.resolve();
    await asking;
    expect(session.getSnapshot().answer).toBeUndefined();
  });
  it("retains older rows and offers refresh on corpus change; AUTH_REQUIRED clears everything", async () => {
    const { session, api } = setup();
    await session.find(intent);
    api.query.mockRejectedValueOnce(new SearchFailure("RESULTS_CHANGED"));
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({
      changed: true,
      phase: "error",
    });
    expect(session.getSnapshot().rows).toHaveLength(1);
    api.query.mockRejectedValueOnce(new SearchFailure("AUTH_REQUIRED"));
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({
      auth: "signed-out",
      ownerId: null,
      rows: [],
      draft: "",
    });
  });
});
describe("owner-bound capability recovery", () => {
  it("refreshes indexing availability after successful Find without starting Ask", async () => {
    const { session, api } = setup();
    await session.loadCapabilities();
    api.capabilities.mockResolvedValue({
      find: "limited",
      ask: "unavailable",
      reason: "indexing",
    });
    await session.loadCapabilities();
    expect(session.getSnapshot().capabilities?.ask).toBe("unavailable");
    const calls = api.capabilities.mock.calls.length;
    api.capabilities.mockResolvedValue({ find: "ready", ask: "ready" });
    await session.find(intent);
    await vi.waitFor(() =>
      expect(session.getSnapshot().capabilities?.ask).toBe("ready"),
    );
    expect(api.capabilities.mock.calls.length).toBeGreaterThan(calls);
    expect(api.ask).not.toHaveBeenCalled();
  });
  it("expires ready capabilities by 60 seconds and revalidates on active Search", async () => {
    vi.useFakeTimers();
    try {
      const { session, api } = setup();
      session.enterRoute("active-route", "");
      await session.loadCapabilities();
      const calls = api.capabilities.mock.calls.length;
      api.capabilities.mockResolvedValue({
        find: "unavailable",
        ask: "unavailable",
        reason: "disabled",
      });
      await vi.advanceTimersByTimeAsync(59999);
      expect(api.capabilities).toHaveBeenCalledTimes(calls);
      await vi.advanceTimersByTimeAsync(1);
      expect(api.capabilities.mock.calls.length).toBeGreaterThan(calls);
      expect(session.getSnapshot().capabilities?.ask).toBe("unavailable");
      expect(api.ask).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("revalidates on reentry and never restores a recorded route's old capability", async () => {
    const { session, api } = setup();
    session.enterRoute("ready-route", "");
    await session.loadCapabilities();
    await session.find(intent);
    session.leaveRoute(0);
    api.capabilities.mockResolvedValue({
      find: "limited",
      ask: "unavailable",
      reason: "indexing",
    });
    await session.loadCapabilities();
    const calls = api.capabilities.mock.calls.length;
    api.capabilities.mockResolvedValue({ find: "ready", ask: "ready" });
    session.enterRoute("fresh-reentry", "");
    await vi.waitFor(() =>
      expect(api.capabilities.mock.calls.length).toBeGreaterThan(calls),
    );
    await session.loadCapabilities();
    api.capabilities.mockResolvedValue({
      find: "unavailable",
      ask: "unavailable",
      reason: "disabled",
    });
    await session.loadCapabilities();
    session.leaveRoute(0);
    session.enterRoute("ready-route", "");
    expect(session.getSnapshot().capabilities?.ask).not.toBe("ready");
    expect(session.getSnapshot().intent).toEqual(intent);
    expect(api.ask).not.toHaveBeenCalled();
  });
  it("rejects a held old-owner capability response after the owner switches", async () => {
    const { session, api } = setup();
    await session.loadCapabilities();
    const held = deferred<{ find: string; ask: string }>();
    api.capabilities.mockReturnValueOnce(held.promise);
    const loading = session.loadCapabilities();
    const old = api.capabilities.mock.calls.at(-1)![0];
    api.capabilities.mockResolvedValue({ find: "limited", ask: "unavailable" });
    session.setOwner(ownerB, "signed-in");
    held.resolve({ find: "ready", ask: "ready" });
    await loading;
    await vi.waitFor(() =>
      expect(session.getSnapshot().capabilities?.ask).toBe("unavailable"),
    );
    expect(old.signal.aborted).toBe(true);
    expect(old.current()).toBe(false);
  });
  it("never turns an expired Ask activation into a paid run for a replacement intent", async () => {
    vi.useFakeTimers();
    try {
      const { session, api } = setup();
      await session.find(intent);
      vi.setSystemTime(Date.now() + 60001);
      const held = deferred<{ find: string; ask: string }>();
      api.capabilities.mockReturnValueOnce(held.promise);
      const asking = session.ask();
      session.clear();
      held.resolve({ find: "ready", ask: "ready" });
      await asking;
      expect(session.getSnapshot().answer).toBeUndefined();
      expect(api.ask).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("clears availability failure on explicit recovery while preserving Find and unsent draft", async () => {
    const { session, api } = setup();
    await session.find(intent);
    session.setDraft("unsent idea");
    api.capabilities.mockRejectedValueOnce(
      new SearchFailure("CAPABILITY_UNAVAILABLE"),
    );
    await session.loadCapabilities();
    expect(session.getSnapshot().capabilities).toBeUndefined();
    expect(session.getSnapshot()).toMatchObject({
      capabilityPhase: "error",
      capabilityError: "CAPABILITY_UNAVAILABLE",
      phase: "ready",
      intent,
      draft: "unsent idea",
      rows: [{ bookmarkId: "save" }],
    });
    await session.loadCapabilities();
    expect(session.getSnapshot().capabilities?.ask).toBe("ready");
    expect(session.getSnapshot().capabilityError).toBeUndefined();
    expect(session.getSnapshot().error).toBeUndefined();
    expect(api.ask).not.toHaveBeenCalled();
  });
});
describe("serialized local history", () => {
  it("allows an owner-bound failed purge Retry while signed out without admitting recents", async () => {
    const store = memory();
    let fail = true;
    const api = {
      query: vi.fn().mockResolvedValue(page()),
      capabilities: vi.fn().mockResolvedValue({ find: "ready", ask: "ready" }),
    };
    const session = new SearchSession(
      {
        ...store,
        removeItem: (key) => {
          if (fail && !key.endsWith(":pending-purge")) throw Error("disk");
          store.removeItem(key);
        },
      },
      api as never,
    );
    session.setOwner(ownerA, "signed-in");
    await session.find(intent);
    await vi.waitFor(() =>
      expect(store.values.get(`search-history:v1:${ownerA}`)).toBeTruthy(),
    );
    session.setOwner(null, "signed-out", false, true);
    await vi.waitFor(() =>
      expect(session.getSnapshot().historyError).toContain(
        "could not be erased",
      ),
    );
    expect(session.getSnapshot().history).toEqual([]);
    fail = false;
    await session.deleteHistory("retry");
    expect(store.values.get(`search-history:v1:${ownerA}`)).toBeUndefined();
    expect(session.getSnapshot()).toMatchObject({
      auth: "signed-out",
      history: [],
    });
    expect(session.getSnapshot().historyError).toBeUndefined();
  });

  it("bounds records, canonical deduplicates, expires and excludes future or corrupt records", async () => {
    const store = memory(),
      now = Date.parse("2026-12-04T00:00:00Z"),
      h = new SearchHistory(ownerA, store, () => now);
    for (let i = 0; i < 12; i++)
      await h.commit({ ...intent, query: `idea ${i}` });
    expect(await h.read()).toHaveLength(10);
    await h.commit({ ...intent, query: " idea   11 " });
    expect(await h.read()).toHaveLength(10);
    expect((await h.read())[0].intent.query).toBe("idea 11");
    store.values.set(
      h.key,
      JSON.stringify({
        version: 1,
        ownerId: ownerA,
        records: [
          { intent, committedAt: "2026-10-01T00:00:00Z" },
          { intent, committedAt: "2027-01-01T00:00:00Z" },
        ],
      }),
    );
    expect(await h.read()).toEqual([]);
    store.values.set(h.key, "{broken");
    expect(await h.read()).toEqual([]);
  });
  it("finishes dispatched writes before deletion and rejects queued stale promotions", async () => {
    const store = memory(),
      held = deferred<void>();
    let started = false;
    const h = new SearchHistory(ownerA, {
      ...store,
      setItem: async (key, value) => {
        if (key === h.key && !started) {
          started = true;
          await held.promise;
        }
        store.setItem(key, value);
      },
    });
    const first = h.commit(intent);
    await Promise.resolve();
    await Promise.resolve();
    const queued = h.commit({ ...intent, query: "late" }),
      purge = h.delete("purge");
    held.resolve();
    await Promise.all([first, queued, purge]);
    expect(store.values.get(h.key)).toBeUndefined();
    expect(await h.read()).toEqual([]);
  });
  it("quarantines failed purge including new bootstrap, then Retry erases it", async () => {
    const store = memory();
    let fail = true;
    const storage = {
      ...store,
      removeItem: (key: string) => {
        if (
          fail &&
          key.includes("search-history:v1:") &&
          !key.endsWith("pending-purge")
        )
          throw Error("disk");
        store.removeItem(key);
      },
    };
    const h = new SearchHistory(ownerA, storage);
    await h.commit(intent);
    await expect(h.delete("purge")).rejects.toThrow();
    expect(await h.read()).toEqual([]);
    await h.commit({ ...intent, query: "blocked" });
    const bootstrap = new SearchHistory(ownerA, storage);
    expect(await bootstrap.read()).toEqual([]);
    fail = false;
    await bootstrap.retry();
    expect(store.values.get(h.key)).toBeUndefined();
  });
});
