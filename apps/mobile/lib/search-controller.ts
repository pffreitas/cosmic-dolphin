import type {
  SearchAskEventV2,
  SearchAskSourceV2,
  SearchCapabilitiesV2,
  SearchEvidenceResponseV2,
  SearchEvidenceV2,
  SearchFacetItemV2,
  SearchHitV2,
  SearchIntentV2,
  SearchPageV2,
  SearchScopeV2,
  SearchV2Api,
} from "@cosmic-dolphin/api-client";
import {
  globalSearchScope,
  intentKey,
  normalizeSearchQuery,
  searchHistory,
  validSearchIntent,
  type SearchRecent,
} from "./search-history";
import { getCachedSearchLibrary } from "./bookmark-cache";
import { offlineFind, type OfflineSearch } from "./search-offline";
import {
  SearchFailure,
  searchClient,
  searchFailure,
  streamAsk,
} from "./search-v2";

export type AskRun = {
  runId: string;
  phase:
    | "starting"
    | "streaming"
    | "answered"
    | "abstained"
    | "stopped"
    | "error";
  text: string;
  sources: SearchAskSourceV2[];
  error?: string;
};
export type PreviewState = {
  origin?: "answer" | "result";
  phase: "loading" | "ready" | "error";
  token: string;
  title: string;
  domain: string;
  bookmarkId: string;
  evidence?: SearchEvidenceV2;
  error?: string;
};
export interface SearchState {
  draft: string;
  scope: SearchScopeV2;
  intent?: SearchIntentV2;
  phase: "idle" | "loading" | "ready" | "error" | "auth";
  hits: SearchHitV2[];
  rejectedEvidenceTokens: ReadonlySet<string>;
  page?: SearchPageV2;
  error?: string;
  pageLoading: boolean;
  offline?: OfflineSearch;
  offlineCount: number;
  ask?: AskRun;
  preview?: PreviewState;
  filterCount?: number;
  recents: SearchRecent[];
  historyError?: string;
  capabilities?: SearchCapabilitiesV2;
  facets: {
    phase: "idle" | "loading" | "ready" | "error";
    collections: SearchFacetItemV2[];
    tags: SearchFacetItemV2[];
    error?: string;
  };
  scrollOffset: number;
}
const initial = (): SearchState => ({
  draft: "",
  scope: globalSearchScope(),
  phase: "idle",
  hits: [],
  rejectedEvidenceTokens: new Set(),
  pageLoading: false,
  recents: [],
  offlineCount: 0,
  facets: { phase: "idle", collections: [], tags: [] },
  scrollOffset: 0,
});
export interface SearchDependencies {
  client: typeof searchClient;
  cache: typeof getCachedSearchLibrary;
  stream: typeof streamAsk;
}
const dependencies: SearchDependencies = {
  client: searchClient,
  cache: getCachedSearchLibrary,
  stream: streamAsk,
};
export class SearchController {
  private state = initial();
  private listeners = new Set<() => void>();
  private alive = true;
  private attempt = 0;
  private previewAttempt = 0;
  private facetAttempt = 0;
  private findAbort?: AbortController;
  private askAbort?: AbortController;
  private previewAbort?: AbortController;
  private facetAbort?: AbortController;
  private countAbort?: AbortController;
  private countTimer?: ReturnType<typeof setTimeout>;
  private previewInput?: {
    origin: PreviewState["origin"];
    bookmarkId: string;
    title: string;
    domain: string;
    evidence: SearchEvidenceV2;
  };
  private focusNode?: number;
  rememberControl(node?: number) {
    if (!this.state.preview) this.focusNode = node;
  }
  previewReturnNode() {
    return this.focusNode;
  }
  constructor(
    readonly owner: string | undefined,
    readonly generation: number,
    private currentOwner: () => boolean,
    private deps = dependencies,
  ) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private current = () => this.alive && !!this.owner && this.currentOwner();
  private update(change: Partial<SearchState>) {
    if (!this.current()) return;
    this.state = { ...this.state, ...change };
    this.listeners.forEach((l) => l());
  }
  dispose() {
    this.alive = false;
    this.cancel();
    this.state = initial();
  }
  private cancel() {
    this.cancelFilterCount();
    this.focusNode = undefined;
    this.previewInput = undefined;
    ++this.attempt;
    ++this.previewAttempt;
    ++this.facetAttempt;
    this.findAbort?.abort();
    this.askAbort?.abort();
    this.previewAbort?.abort();
    this.facetAbort?.abort();
    if (this.state.facets.phase === "loading")
      this.state = { ...this.state, facets: initial().facets };
  }
  fresh(query = "") {
    this.cancel();
    this.state = {
      ...initial(),
      draft: query,
      recents: this.state.recents,
      historyError: this.state.historyError,
    };
    this.listeners.forEach((l) => l());
  }
  draft(value: string) {
    if (!normalizeSearchQuery(value)) {
      this.clear();
      return;
    }
    this.update({ draft: value });
  }
  clear() {
    this.cancel();
    this.update({
      draft: "",
      intent: undefined,
      phase: "idle",
      hits: [],
      rejectedEvidenceTokens: new Set(),
      page: undefined,
      offline: undefined,
      ask: undefined,
      preview: undefined,
      filterCount: undefined,
      error: undefined,
      pageLoading: false,
      scrollOffset: 0,
    });
  }
  place(offset: number) {
    this.state = { ...this.state, scrollOffset: offset };
  }
  async loadHistory() {
    if (!this.current()) return;
    try {
      const recents = await searchHistory.load(this.owner!, this.current);
      this.update({ recents, historyError: undefined });
    } catch {
      this.update({
        recents: [],
        historyError: "Recent searches could not be erased from this device.",
      });
    }
  }
  async removeHistory(intent?: SearchIntentV2) {
    if (!this.current()) return;
    this.update({ recents: [] });
    try {
      await searchHistory.remove(this.owner!, intent);
      await this.loadHistory();
    } catch {
      this.update({
        recents: [],
        historyError: "Recent searches could not be erased from this device.",
      });
    }
  }
  async purgeHistory() {
    if (!this.current()) return;
    this.update({ recents: [] });
    try {
      await searchHistory.purge(this.owner!);
      this.update({ recents: [], historyError: undefined });
    } catch {
      this.update({
        recents: [],
        historyError: "Recent searches could not be erased from this device.",
      });
    }
  }
  submit() {
    const query = normalizeSearchQuery(this.state.draft);
    if (!query) {
      this.clear();
      return;
    }
    const intent = { query, scope: this.state.scope };
    if (!validSearchIntent(intent)) {
      this.update({ error: "INVALID_QUERY" });
      return;
    }
    void this.find(intent, true);
  }
  replay(intent: SearchIntentV2) {
    this.update({ draft: intent.query });
    void this.find(intent, true);
  }
  apply(scope: SearchScopeV2) {
    this.update({ scope });
    if (this.state.intent)
      void this.find({ query: this.state.intent.query, scope }, true);
  }
  retry() {
    if (this.state.intent) void this.find(this.state.intent, false);
  }
  async find(intent: SearchIntentV2, record: boolean) {
    if (!this.current()) return;
    this.cancel();
    const attempt = this.attempt;
    const abort = (this.findAbort = new AbortController());
    const current = () => this.current() && attempt === this.attempt;
    this.update({
      intent,
      scope: intent.scope,
      phase: "loading",
      error: undefined,
      hits: [],
      rejectedEvidenceTokens: new Set(),
      page: undefined,
      offline: undefined,
      offlineCount: 0,
      ask: undefined,
      preview: undefined,
      filterCount: undefined,
      pageLoading: false,
      scrollOffset: 0,
    });
    if (record)
      void searchHistory
        .commit(this.owner!, intent, current)
        .then(() => this.loadHistory())
        .catch(() =>
          this.update({
            recents: [],
            historyError: "Recent searches are unavailable on this device.",
          }),
        );
    try {
      const client = await this.deps.client(this.owner!, abort.signal, current);
      let capabilities: SearchCapabilitiesV2;
      try {
        capabilities = await client.searchV2Capabilities({
          signal: abort.signal,
        });
      } catch (error) {
        if ((error as { response?: Response }).response?.status === 404)
          throw new SearchFailure("UNSUPPORTED_VERSION");
        throw error;
      }
      if (!current()) return;
      this.update({ capabilities });
      if (capabilities.find === "unavailable")
        throw new SearchFailure("CAPABILITY_UNAVAILABLE");
      const page = await client.searchV2Query(
        { searchQueryRequestV2: { intent, mode: "hybrid", limit: 20 } },
        { signal: abort.signal },
      );
      if (!current()) return;
      if (intentKey(page.intent) !== intentKey(intent))
        throw new SearchFailure("RESULTS_CHANGED");
      this.update({ page, hits: page.hits, phase: "ready" });
    } catch (error) {
      if (!current() || abort.signal.aborted) return;
      const failure = await searchFailure(error);
      if (!current()) return;
      if (failure.code === "AUTH_REQUIRED") {
        this.authLost();
        return;
      }
      if (
        ["NETWORK_UNAVAILABLE", "UNSUPPORTED_VERSION"].includes(failure.code)
      ) {
        try {
          const cached = await this.deps.cache(this.owner!);
          if (!current()) return;
          const offline = offlineFind(
            this.owner!,
            intent,
            cached.bookmarks,
            cached.cachedAt,
          );
          this.update({
            phase: "ready",
            offline,
            hits: offline.hits.slice(0, 20),
            offlineCount: 20,
            error:
              failure.code === "UNSUPPORTED_VERSION" ? failure.code : undefined,
          });
          return;
        } catch {
          if (!current()) return;
        }
      }
      this.update({
        phase: "error",
        error:
          failure.code +
          (failure.retryAfter ? ` · Retry in ${failure.retryAfter}s` : ""),
      });
    }
  }
  async more() {
    if (this.state.offline) {
      const n = this.state.offlineCount + 20;
      this.update({
        hits: this.state.offline.hits.slice(0, n),
        offlineCount: n,
      });
      return;
    }
    const { page, intent } = this.state;
    if (!page?.hasMore || !page.nextCursor || !intent || this.state.pageLoading)
      return;
    const attempt = this.attempt;
    const current = () => this.current() && attempt === this.attempt;
    const abort = this.findAbort!;
    this.update({ pageLoading: true, error: undefined });
    try {
      const client = await this.deps.client(this.owner!, abort.signal, current);
      const next = await client.searchV2Query(
        {
          searchQueryRequestV2: {
            intent,
            mode: "hybrid",
            limit: 20,
            cursor: page.nextCursor,
          },
        },
        { signal: abort.signal },
      );
      if (!current()) return;
      if (
        intentKey(next.intent) !== intentKey(intent) ||
        next.ownerRevision !== page.ownerRevision ||
        next.dateAnchor.getTime() !== page.dateAnchor.getTime()
      )
        throw new SearchFailure("RESULTS_CHANGED");
      const ids = new Set(this.state.hits.map((h) => h.bookmarkId));
      if (next.hits.some((h) => ids.has(h.bookmarkId)))
        throw new SearchFailure("RESULTS_CHANGED");
      this.update({
        page: next,
        hits: [...this.state.hits, ...next.hits],
        pageLoading: false,
      });
    } catch (error) {
      const failure = await searchFailure(error);
      if (!current()) return;
      if (failure.code === "AUTH_REQUIRED") this.authLost();
      else this.update({ pageLoading: false, error: failure.code });
    }
  }
  private cancelFilterCount() {
    clearTimeout(this.countTimer);
    this.countAbort?.abort();
  }
  previewFilterCount(scope?: SearchScopeV2) {
    this.cancelFilterCount();
    const { intent, page, hits, filterCount } = this.state;
    if (filterCount !== undefined) this.update({ filterCount: undefined });
    if (!scope || !intent || !page || !this.current()) return;
    const pending = { query: intent.query, scope };
    if (intentKey(pending) === intentKey(intent)) {
      if (!page.hasMore && page.coverage.status === "complete")
        this.update({ filterCount: hits.length });
      return;
    }
    const { signal } = (this.countAbort = new AbortController());
    const current = () => this.current() && !signal.aborted;
    this.countTimer = setTimeout(async () => {
      try {
        const client = await this.deps.client(this.owner!, signal, current);
        if (!current()) return;
        const result = await client.searchV2Query(
          {
            searchQueryRequestV2: {
              intent: pending,
              mode: "hybrid",
              limit: 20,
            },
          },
          { signal },
        );
        if (
          current() &&
          intentKey(result.intent) === intentKey(pending) &&
          !result.hasMore &&
          result.coverage.status === "complete"
        )
          this.update({ filterCount: result.hits.length });
      } catch (error) {
        if (!current()) return;
        const failure = await searchFailure(error);
        if (current() && failure.code === "AUTH_REQUIRED") this.authLost();
      }
    }, 300);
  }
  async loadFacets(mode: "suggestions" | "all" = "all") {
    if (this.state.offline) {
      this.update({
        facets: {
          phase: "ready",
          collections: this.state.offline.collections,
          tags: this.state.offline.tags,
        },
      });
      return;
    }
    this.facetAbort?.abort();
    const abort = (this.facetAbort = new AbortController());
    const attempt = ++this.facetAttempt;
    const current = () => this.current() && attempt === this.facetAttempt;
    this.update({ facets: { phase: "loading", collections: [], tags: [] } });
    try {
      const client = await this.deps.client(this.owner!, abort.signal, current);
      const load = async (kind: "collections" | "tags") => {
        const items: SearchFacetItemV2[] = [];
        let cursor: string | undefined;
        let revision: string | undefined;
        do {
          const page = await client.searchV2Facets(
            { kind, limit: mode === "suggestions" ? 3 : 50, cursor },
            { signal: abort.signal },
          );
          if (!current()) throw new SearchFailure("CANCELLED");
          if (revision && revision !== page.ownerRevision)
            throw new SearchFailure("RESULTS_CHANGED");
          revision = page.ownerRevision;
          items.push(...page.items);
          if (mode === "suggestions") break;
          if (page.hasMore && (!page.nextCursor || page.nextCursor === cursor))
            throw new SearchFailure("INVALID_CURSOR");
          cursor = page.hasMore ? page.nextCursor : undefined;
        } while (cursor);
        return items;
      };
      const collections = await load("collections");
      const tags = mode === "suggestions" ? [] : await load("tags");
      if (current())
        this.update({ facets: { phase: "ready", collections, tags } });
    } catch (error) {
      const failure = await searchFailure(error);
      if (current()) {
        if (failure.code === "AUTH_REQUIRED") this.authLost();
        else
          this.update({
            facets: {
              ...this.state.facets,
              phase: "error",
              error: failure.code,
            },
          });
      }
    }
  }
  closePreview() {
    ++this.previewAttempt;
    this.previewAbort?.abort();
    this.previewInput = undefined;
    this.update({ preview: undefined });
  }
  retryPreview() {
    const p = this.previewInput;
    if (
      p &&
      !["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(
        this.state.preview?.error || "",
      )
    )
      void this.preview(p.bookmarkId, p.title, p.domain, p.evidence, p.origin);
  }
  async preview(
    bookmarkId: string,
    title: string,
    domain: string,
    evidence: SearchEvidenceV2,
    origin: PreviewState["origin"] = "result",
  ) {
    this.previewInput = { bookmarkId, title, domain, evidence, origin };
    this.previewAbort?.abort();
    const abort = (this.previewAbort = new AbortController());
    const attempt = ++this.previewAttempt;
    const current = () => this.current() && attempt === this.previewAttempt;
    const base = {
      bookmarkId,
      title,
      domain,
      origin,
      token: evidence.evidenceToken,
    };
    if (this.state.rejectedEvidenceTokens.has(evidence.evidenceToken)) {
      this.previewInput = undefined;
      this.update({
        preview: { ...base, phase: "error", error: "EVIDENCE_CHANGED" },
      });
      return;
    }
    if (!evidence.evidenceToken) {
      this.update({ preview: { ...base, phase: "ready", evidence } });
      return;
    }
    this.update({ preview: { ...base, phase: "loading" } });
    try {
      const client = await this.deps.client(this.owner!, abort.signal, current);
      if (!current() || abort.signal.aborted) return;
      const result: SearchEvidenceResponseV2 = await client.searchV2Evidence(
        { searchV2EvidenceRequest: { evidenceToken: evidence.evidenceToken } },
        { signal: abort.signal },
      );
      if (
        result.bookmarkId !== bookmarkId ||
        result.evidence.evidenceToken !== evidence.evidenceToken ||
        result.evidence.sourceVersion !== evidence.sourceVersion ||
        result.evidence.text !== evidence.text
      )
        throw new SearchFailure("EVIDENCE_CHANGED");
      if (current())
        this.update({
          preview: {
            ...base,
            phase: "ready",
            title: result.title,
            domain: result.domain,
            evidence: result.evidence,
          },
        });
    } catch (error) {
      const failure = await searchFailure(error);
      if (!current()) return;
      if (failure.code === "AUTH_REQUIRED") {
        this.authLost();
        return;
      }
      if (["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(failure.code)) {
        this.previewInput = undefined;
        this.update({
          preview: { ...base, phase: "error", error: failure.code },
          rejectedEvidenceTokens: new Set([
            ...this.state.rejectedEvidenceTokens,
            evidence.evidenceToken,
          ]),
          ask: this.state.ask
            ? {
                ...this.state.ask,
                sources: this.state.ask.sources.map((s) => ({
                  ...s,
                  passages: s.passages.filter(
                    (p) => p.evidenceToken !== evidence.evidenceToken,
                  ),
                })),
              }
            : undefined,
        });
      } else {
        this.update({
          preview: { ...base, phase: "error", error: failure.code },
        });
      }
    }
  }
  async ask() {
    const { intent, page, offline, capabilities } = this.state;
    if (
      !intent ||
      !page ||
      offline ||
      capabilities?.ask !== "ready" ||
      normalizeSearchQuery(this.state.draft) !== intent.query ||
      ["starting", "streaming"].includes(this.state.ask?.phase || "")
    )
      return;
    this.askAbort?.abort();
    const abort = (this.askAbort = new AbortController());
    const runId =
      globalThis.crypto?.randomUUID?.() ||
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const n = Math.floor(Math.random() * 16);
        return (c === "x" ? n : (n & 3) | 8).toString(16);
      });
    const attempt = this.attempt;
    const current = () =>
      this.current() &&
      attempt === this.attempt &&
      this.state.ask?.runId === runId;
    this.update({ ask: { runId, phase: "starting", text: "", sources: [] } });
    try {
      const client: SearchV2Api = await this.deps.client(
        this.owner!,
        abort.signal,
        current,
      );
      await this.deps.stream(
        client,
        {
          intent,
          runId,
          dateAnchor: page.dateAnchor,
          ownerRevision: page.ownerRevision,
        },
        abort.signal,
        (event) => {
          if (!current() || abort.signal.aborted) return;
          this.acceptAsk(event);
        },
      );
    } catch (error) {
      const failure = await searchFailure(error);
      if (!current() || abort.signal.aborted) return;
      if (failure.code === "AUTH_REQUIRED") this.authLost();
      else
        this.update({
          ask: { ...this.state.ask!, phase: "error", error: failure.code },
        });
    }
  }
  private acceptAsk(event: SearchAskEventV2) {
    const ask = this.state.ask!;
    if (event.event === "start") {
      if (
        intentKey(event.intent) !== intentKey(this.state.intent!) ||
        event.ownerRevision !== this.state.page?.ownerRevision ||
        event.dateAnchor.getTime() !== this.state.page?.dateAnchor.getTime() ||
        event.policyVersion !== this.state.page?.policyVersion
      )
        throw new SearchFailure("RESULTS_CHANGED");
    } else if (event.event === "sources")
      this.update({
        ask: {
          ...ask,
          phase: "streaming",
          sources: event.sources.map((source) => ({
            ...source,
            passages: source.passages.filter(
              (passage) =>
                !this.state.rejectedEvidenceTokens.has(passage.evidenceToken),
            ),
          })),
        },
      });
    else if (event.event === "delta")
      this.update({ ask: { ...ask, text: ask.text + event.text } });
    else if (event.event === "done")
      this.update({ ask: { ...ask, phase: event.outcome } });
    else if (event.event === "error")
      this.update({ ask: { ...ask, phase: "error", error: event.code } });
  }
  stop() {
    this.askAbort?.abort();
    if (
      this.state.ask &&
      ["starting", "streaming"].includes(this.state.ask.phase)
    )
      this.update({ ask: { ...this.state.ask, phase: "stopped" } });
  }
  removeAnswer() {
    this.askAbort?.abort();
    this.update({ ask: undefined });
  }
  private authLost() {
    this.cancel();
    this.state = { ...initial(), phase: "auth" };
    this.listeners.forEach((l) => l());
  }
}
