import type {
  SearchAskSourceV2,
  SearchCapabilitiesV2,
  SearchEvidenceV2,
  SearchFacetItemV2,
  SearchHitV2,
  SearchIntentV2,
  SearchPageV2,
  SearchScopeV2,
} from "@cosmic-dolphin/api-client";
import { SearchClientAPI, type SearchAuthority } from "@/lib/api/search-client";
import {
  SearchHistory,
  type HistoryStorage,
  type RecentSearch,
} from "./history";
import {
  canonicalIntent,
  GLOBAL_SCOPE,
  intentKey,
  normalizeQuery,
  queryError,
} from "./intent";
import { SearchFailure } from "./stream";

export interface SearchAnswerState {
  runId: string;
  query: string;
  scope: SearchScopeV2;
  text: string;
  sources: SearchAskSourceV2[];
  phase:
    | "preparing"
    | "streaming"
    | "answered"
    | "abstained"
    | "stopped"
    | "error";
  code?: string;
  retryAfter?: number;
}
export interface SearchPreview {
  bookmarkId: string;
  title: string;
  domain: string;
  token: string;
  evidence?: SearchEvidenceV2;
  phase: "loading" | "ready" | "error" | "changed";
  code?: string;
  historical?: boolean;
}
export interface SearchState {
  routeEntered?: boolean;
  ownerId: string | null;
  epoch: number;
  auth: "unknown" | "signed-in" | "signed-out";
  draft: string;
  scope: SearchScopeV2;
  intent?: SearchIntentV2;
  attempt: number;
  phase: "idle" | "loading" | "ready" | "error" | "offline";
  rows: SearchHitV2[];
  page?: SearchPageV2;
  error?: string;
  retryAfter?: number;
  validation?: string;
  changed: boolean;
  moreFailed?: boolean;
  rejectedTokens?: string[];
  online: boolean;
  answer?: SearchAnswerState;
  preview?: SearchPreview;
  filterDraft?: SearchScopeV2;
  facets: { collections: SearchFacetItemV2[]; tags: SearchFacetItemV2[] };
  facetPhase: "idle" | "loading" | "ready" | "error";
  facetError?: string;
  history: RecentSearch[];
  historyError?: string;
  capabilities?: SearchCapabilitiesV2;
  capabilitiesCheckedAt?: number;
  capabilityPhase: "idle" | "loading" | "ready" | "error";
  capabilityError?: string;
}
const empty = (
  epoch = 0,
  ownerId: string | null = null,
  auth: SearchState["auth"] = "unknown",
): SearchState => ({
  ownerId,
  epoch,
  auth,
  draft: "",
  scope: { ...GLOBAL_SCOPE },
  attempt: 0,
  phase: "idle",
  rows: [],
  changed: false,
  online: true,
  facets: { collections: [], tags: [] },
  facetPhase: "idle",
  history: [],
  capabilityPhase: "idle",
});
const CAPABILITY_TTL_MS = 60000;
export class SearchSession {
  private state: SearchState = empty();
  private listeners = new Set<() => void>();
  private controllers = new Set<AbortController>();
  private findController?: AbortController;
  private askController?: AbortController;
  private previewController?: AbortController;
  private facetController?: AbortController;
  private capabilityController?: AbortController;
  private capabilityExpiry?: ReturnType<typeof setTimeout>;
  private histories = new Map<string, SearchHistory>();
  private routes = new Map<string, { state: SearchState; scroll: number }>();
  private routeId?: string;
  private pendingReplay?: {
    owner: string;
    epoch: number;
    intent: SearchIntentV2;
  };
  constructor(
    private storage: HistoryStorage,
    private api = SearchClientAPI,
  ) {}
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = () => this.state;
  private replace(state: SearchState) {
    this.state = state;
    this.listeners.forEach((fn) => fn());
  }
  private patch(patch: Partial<SearchState>) {
    this.replace({ ...this.state, ...patch });
  }
  private history(owner: string) {
    let h = this.histories.get(owner);
    if (!h) {
      h = new SearchHistory(owner, this.storage);
      this.histories.set(owner, h);
    }
    return h;
  }
  setOwner(
    ownerId: string | null,
    auth: SearchState["auth"],
    explicitSignIn = false,
    signOut = false,
  ) {
    const old = this.state.ownerId;
    if (old === ownerId && this.state.auth === auth && !explicitSignIn) return;
    this.controllers.forEach((c) => c.abort());
    this.controllers.clear();
    clearTimeout(this.capabilityExpiry);
    this.capabilityExpiry = undefined;
    this.routes.clear();
    this.routeId = undefined;
    this.pendingReplay = undefined;
    this.state = {
      ...empty(this.state.epoch + 1, ownerId, auth),
      online: this.state.online,
    };
    this.listeners.forEach((fn) => fn());
    if (old && signOut)
      void this.history(old)
        .delete("purge")
        .catch(() => {
          if (!this.state.ownerId || this.state.ownerId === old)
            this.patch({
              historyError:
                "Recent searches could not be erased from this device.",
            });
        });
    if (ownerId) {
      if (explicitSignIn)
        void this.history(ownerId)
          .delete("purge")
          .then(
            () => this.loadHistory(),
            () => {
              if (this.state.ownerId === ownerId)
                this.patch({
                  historyError:
                    "Recent searches could not be erased from this device.",
                });
            },
          );
      else void this.loadHistory();
      void this.loadCapabilities();
    }
  }
  authority(controller = new AbortController()): SearchAuthority | undefined {
    const { ownerId, epoch } = this.state;
    if (!ownerId || this.state.auth !== "signed-in") return;
    this.controllers.add(controller);
    controller.signal.addEventListener(
      "abort",
      () => this.controllers.delete(controller),
      { once: true },
    );
    return {
      ownerId,
      signal: controller.signal,
      current: () =>
        this.state.ownerId === ownerId &&
        this.state.epoch === epoch &&
        this.state.auth === "signed-in",
    };
  }
  private fail(cause: unknown, fallback: string) {
    if (cause instanceof SearchFailure) return cause;
    return new SearchFailure(fallback);
  }
  private authFailure(cause: SearchFailure) {
    if (cause.code === "AUTH_REQUIRED") {
      this.setOwner(null, "signed-out");
      return true;
    }
    return false;
  }
  private capabilitiesFresh() {
    return (
      !!this.state.capabilities &&
      this.state.capabilitiesCheckedAt !== undefined &&
      Date.now() - this.state.capabilitiesCheckedAt < CAPABILITY_TTL_MS
    );
  }
  async loadCapabilities(force = true) {
    if (!this.state.online) return;
    if (!force && this.capabilitiesFresh()) return;
    if (
      this.state.capabilityPhase === "loading" &&
      this.capabilityController &&
      !this.capabilityController.signal.aborted
    )
      return;
    const c = new AbortController(),
      a = this.authority(c);
    if (!a) return;
    this.capabilityController = c;
    clearTimeout(this.capabilityExpiry);
    this.patch({
      capabilities: undefined,
      capabilitiesCheckedAt: undefined,
      capabilityPhase: "loading",
      capabilityError: undefined,
    });
    try {
      const capabilities = await this.api.capabilities(a);
      if (!a.current() || c.signal.aborted) return;
      const capabilitiesCheckedAt = Date.now();
      this.patch({
        capabilities,
        capabilitiesCheckedAt,
        capabilityPhase: "ready",
      });
      this.capabilityExpiry = setTimeout(() => {
        if (
          !a.current() ||
          this.state.capabilitiesCheckedAt !== capabilitiesCheckedAt
        )
          return;
        this.patch({
          capabilities: undefined,
          capabilitiesCheckedAt: undefined,
          capabilityPhase: "idle",
        });
        if (this.state.routeEntered && this.state.online)
          void this.loadCapabilities();
      }, CAPABILITY_TTL_MS);
    } catch (cause) {
      if (!a.current() || c.signal.aborted) return;
      const e = this.fail(cause, "CAPABILITY_UNAVAILABLE");
      if (!this.authFailure(e))
        this.patch({ capabilityPhase: "error", capabilityError: e.code });
    } finally {
      this.controllers.delete(c);
      if (this.capabilityController === c)
        this.capabilityController = undefined;
    }
  }
  revalidateCapabilities = () =>
    this.loadCapabilities(
      this.state.capabilities?.ask === "unavailable" ||
        this.state.capabilities?.find === "unavailable" ||
        this.state.capabilityPhase === "error",
    );
  async loadHistory() {
    const { ownerId, epoch } = this.state;
    if (!ownerId) return;
    try {
      const h = this.history(ownerId),
        records = await h.read();
      if (this.state.ownerId === ownerId && this.state.epoch === epoch)
        this.patch({
          history: records,
          historyError: h.blocked
            ? "Recent searches could not be erased from this device."
            : undefined,
        });
    } catch {
      if (this.state.ownerId === ownerId && this.state.epoch === epoch)
        this.patch({
          history: [],
          historyError: "Recent searches are unavailable.",
        });
    }
  }
  async deleteHistory(kind: "clear" | "remove" | "retry", key?: string) {
    const epoch = this.state.epoch;
    const ownerId =
      this.state.ownerId ??
      (kind === "retry"
        ? [...this.histories].find(([, history]) => history.blocked)?.[0]
        : undefined);
    if (!ownerId) return;
    this.patch({ history: [], historyError: undefined });
    try {
      const h = this.history(ownerId);
      await (kind === "retry" ? h.retry() : h.delete(kind, key));
      if (this.state.epoch === epoch) await this.loadHistory();
    } catch {
      if (this.state.epoch === epoch)
        this.patch({
          historyError: "Recent searches could not be erased from this device.",
        });
    }
  }
  setDraft(draft: string) {
    this.patch({ draft, validation: undefined });
    if (!normalizeQuery(draft)) this.clear();
  }
  clear() {
    this.findController?.abort();
    this.askController?.abort();
    this.previewController?.abort();
    this.patch({
      draft: "",
      intent: undefined,
      rows: [],
      page: undefined,
      answer: undefined,
      preview: undefined,
      phase: "idle",
      error: undefined,
      validation: undefined,
      changed: false,
      attempt: this.state.attempt + 1,
    });
  }
  setOnline(online: boolean) {
    if (!online) {
      this.findController?.abort();
      this.stopAsk();
      this.patch({ online, phase: this.state.intent ? "offline" : "idle" });
    } else this.patch({ online });
  }
  async find(
    input?: SearchIntentV2,
    options: {
      preserveDraft?: boolean;
      history?: boolean;
      more?: boolean;
      route?: boolean;
    } = {},
  ) {
    if (!this.state.ownerId) return;
    const intent = canonicalIntent(
      input ?? { query: this.state.draft, scope: this.state.scope },
    );
    const validation = queryError(intent.query);
    if (validation) {
      this.patch({ validation });
      return;
    }
    if (!intent.query) {
      this.clear();
      return;
    }
    const same =
        this.state.intent && intentKey(intent) === intentKey(this.state.intent),
      more = options.more && same;
    const cursor = more ? this.state.page?.nextCursor : undefined;
    if (more && !cursor) return;
    if (
      !more &&
      options.route !== false &&
      typeof window !== "undefined" &&
      window.location.pathname === "/search" &&
      this.routeId
    ) {
      this.stopAsk();
      this.routes.set(this.routeId, {
        state: this.state,
        scroll: window.scrollY,
      });
      this.routeId = crypto.randomUUID();
      window.history.pushState(
        {
          ...window.history.state,
          cdSearch: {
            id: this.routeId,
            owner: this.state.ownerId,
            epoch: this.state.epoch,
          },
        },
        "",
        `/search?q=${encodeURIComponent(intent.query)}`,
      );
    }
    this.findController?.abort();
    this.stopAsk();
    this.previewController?.abort();
    const c = new AbortController(),
      a = this.authority(c);
    if (!a) return;
    this.findController = c;
    const attempt = this.state.attempt + 1;
    this.patch({
      intent,
      scope: intent.scope,
      draft: options.preserveDraft ? this.state.draft : intent.query,
      attempt,
      rows: same ? this.state.rows : [],
      page: same ? this.state.page : undefined,
      answer: more ? this.state.answer : undefined,
      preview: undefined,
      phase: this.state.online ? "loading" : "offline",
      error: undefined,
      validation: undefined,
      changed: false,
      moreFailed: false,
      rejectedTokens: more ? this.state.rejectedTokens : [],
      retryAfter: undefined,
    });
    if (options.history !== false && !more) {
      const owner = a.ownerId;
      void this.history(owner)
        .commit(intent)
        .then(() => {
          if (a.current()) return this.loadHistory();
        })
        .catch(() => {
          if (a.current())
            this.patch({
              history: [],
              historyError: "Recent searches are unavailable.",
            });
        });
    }
    if (!this.state.online) {
      this.controllers.delete(c);
      return;
    }
    void this.loadCapabilities(false);
    const live = () =>
      a.current() && !c.signal.aborted && this.state.attempt === attempt;
    try {
      const page = await this.api.query(
        { ...a, current: live },
        intent,
        cursor,
      );
      if (!live()) return;
      if (intentKey(page.intent) !== intentKey(intent))
        throw new SearchFailure("INVALID_RESPONSE");
      if (
        more &&
        this.state.page &&
        (page.ownerRevision !== this.state.page.ownerRevision ||
          page.dateAnchor.getTime() !== this.state.page.dateAnchor.getTime())
      )
        throw new SearchFailure("RESULTS_CHANGED");
      const rows = more ? [...this.state.rows, ...page.hits] : page.hits;
      if (new Set(rows.map((r) => r.bookmarkId)).size !== rows.length)
        throw new SearchFailure("RESULTS_CHANGED");
      this.patch({ rows, page, phase: "ready" });
      void this.loadCapabilities(!more);
    } catch (cause) {
      if (!live()) return;
      const e = this.fail(cause, "SEARCH_UNAVAILABLE");
      if (this.authFailure(e)) return;
      this.patch({
        phase: "error",
        moreFailed: !!more,
        error: e.code,
        retryAfter: e.retryAfter,
        changed: [
          "RESULTS_CHANGED",
          "CURSOR_EXPIRED",
          "INVALID_CURSOR",
        ].includes(e.code),
      });
    } finally {
      this.controllers.delete(c);
    }
  }
  refresh = () =>
    this.find(this.state.intent, {
      preserveDraft: true,
      history: false,
      route: false,
    });
  more = () =>
    this.find(this.state.intent, {
      preserveDraft: true,
      history: false,
      more: true,
    });
  replay = (intent: SearchIntentV2) => this.find(intent);
  queueReplay(intent: SearchIntentV2) {
    if (this.state.ownerId)
      this.pendingReplay = {
        owner: this.state.ownerId,
        epoch: this.state.epoch,
        intent,
      };
  }
  openFilters() {
    this.patch({ filterDraft: { ...this.state.scope } });
    if (this.state.facetPhase !== "ready") void this.loadFacets();
  }
  editFilters(scope: SearchScopeV2) {
    this.patch({ filterDraft: scope });
  }
  closeFilters() {
    this.facetController?.abort();
    this.patch({
      filterDraft: undefined,
      facetPhase:
        this.state.facetPhase === "loading" ? "idle" : this.state.facetPhase,
    });
  }
  applyFilters() {
    const scope = this.state.filterDraft;
    if (!scope) return;
    this.closeFilters();
    this.patch({ scope });
    if (this.state.intent)
      void this.find(
        { query: this.state.intent.query, scope },
        { preserveDraft: true },
      );
  }
  async loadFacets() {
    if (!this.state.online) {
      this.patch({
        facetPhase:
          this.state.facets.collections.length || this.state.facets.tags.length
            ? "ready"
            : "error",
        facetError: "Offline. Connect to load all filter choices.",
      });
      return;
    }
    this.facetController?.abort();
    const c = new AbortController(),
      a = this.authority(c);
    if (!a) return;
    this.facetController = c;
    this.patch({ facetPhase: "loading", facetError: undefined });
    try {
      const facets: SearchState["facets"] = { collections: [], tags: [] };
      for (const kind of ["collections", "tags"] as const) {
        let cursor: string | undefined;
        const seen = new Set<string>();
        do {
          const page = await this.api.facets(a, kind, cursor);
          if (!a.current() || c.signal.aborted) return;
          facets[kind].push(...page.items);
          cursor = page.hasMore ? page.nextCursor : undefined;
          if (page.hasMore && (!cursor || seen.has(cursor)))
            throw new SearchFailure("INVALID_RESPONSE");
          if (cursor) seen.add(cursor);
        } while (cursor);
      }
      if (a.current() && !c.signal.aborted)
        this.patch({ facets, facetPhase: "ready" });
    } catch (cause) {
      if (a.current() && !c.signal.aborted) {
        const e = this.fail(cause, "SEARCH_UNAVAILABLE");
        if (!this.authFailure(e))
          this.patch({ facetPhase: "error", facetError: e.code });
      }
    } finally {
      this.controllers.delete(c);
    }
  }
  async ask() {
    const initial = this.state;
    if (!this.capabilitiesFresh()) {
      await this.loadCapabilities(false);
      if (
        this.state.ownerId !== initial.ownerId ||
        this.state.epoch !== initial.epoch ||
        this.state.attempt !== initial.attempt ||
        this.state.intent !== initial.intent
      )
        return;
    }
    const { intent, page, draft, online, changed, answer } = this.state;
    if (
      !intent ||
      !page ||
      normalizeQuery(draft) !== intent.query ||
      !online ||
      changed ||
      this.state.capabilities?.ask !== "ready" ||
      answer?.phase === "preparing" ||
      answer?.phase === "streaming"
    )
      return;
    this.askController?.abort();
    const c = new AbortController(),
      a = this.authority(c);
    if (!a) return;
    this.askController = c;
    const runId = crypto.randomUUID(),
      attempt = this.state.attempt;
    const live = () =>
      a.current() &&
      !c.signal.aborted &&
      this.state.attempt === attempt &&
      this.state.answer?.runId === runId;
    this.patch({
      answer: {
        runId,
        query: intent.query,
        scope: intent.scope,
        text: "",
        sources: [],
        phase: "preparing",
      },
    });
    const timeout = setTimeout(() => {
      if (live()) {
        c.abort();
        this.patch({
          answer: {
            ...this.state.answer!,
            phase: "error",
            code: "ASK_TIMEOUT",
          },
        });
      }
    }, 60000);
    try {
      await this.api.ask(
        { ...a, current: live },
        {
          intent,
          runId,
          dateAnchor: page.dateAnchor,
          ownerRevision: page.ownerRevision,
        },
        (event) => {
          if (!live()) return;
          const current = this.state.answer!;
          if (event.event === "start") {
            if (
              intentKey(event.intent) !== intentKey(intent) ||
              event.ownerRevision !== page.ownerRevision ||
              event.dateAnchor.getTime() !== page.dateAnchor.getTime()
            )
              throw new SearchFailure("STREAM_INVALID");
          } else if (event.event === "sources")
            this.patch({ answer: { ...current, sources: event.sources } });
          else if (event.event === "delta")
            this.patch({
              answer: {
                ...current,
                text: current.text + event.text,
                phase: "streaming",
              },
            });
          else if (event.event === "done")
            this.patch({ answer: { ...current, phase: event.outcome } });
          else if (event.event === "error")
            this.patch({
              answer: { ...current, phase: "error", code: event.code },
              changed: event.code === "RESULTS_CHANGED",
            });
        },
      );
    } catch (cause) {
      if (live()) {
        const e = this.fail(cause, "ASK_UNAVAILABLE");
        if (!this.authFailure(e))
          this.patch({
            answer: {
              ...this.state.answer!,
              phase: "error",
              code: e.code,
              retryAfter: e.retryAfter,
            },
            changed: e.code === "RESULTS_CHANGED",
          });
      }
    } finally {
      clearTimeout(timeout);
      this.controllers.delete(c);
    }
  }
  stopAsk() {
    this.askController?.abort();
    const answer = this.state.answer;
    if (answer?.phase === "preparing" || answer?.phase === "streaming")
      this.patch({ answer: { ...answer, phase: "stopped" } });
  }
  removeAnswer() {
    this.askController?.abort();
    this.patch({ answer: undefined });
  }
  async preview(
    bookmarkId: string,
    title: string,
    domain: string,
    evidence: SearchEvidenceV2,
  ) {
    this.previewController?.abort();
    const c = new AbortController(),
      a = this.authority(c);
    if (!a) return;
    this.previewController = c;
    const attempt = this.state.attempt,
      token = evidence.evidenceToken;
    if (this.state.rejectedTokens?.includes(token)) {
      this.patch({
        preview: {
          bookmarkId,
          title,
          domain,
          token,
          phase: "changed",
          code: "EVIDENCE_CHANGED",
        },
      });
      this.controllers.delete(c);
      return;
    }
    const live = () =>
      a.current() &&
      !c.signal.aborted &&
      attempt === this.state.attempt &&
      this.state.preview?.token === token;
    this.patch({
      preview: {
        bookmarkId,
        title,
        domain,
        token,
        phase: this.state.online ? "loading" : "ready",
        evidence: this.state.online ? undefined : evidence,
        historical: !this.state.online,
      },
    });
    if (!this.state.online) return;
    try {
      const response = await this.api.evidence({ ...a, current: live }, token);
      if (!live()) return;
      if (
        response.bookmarkId !== bookmarkId ||
        response.evidence.sourceVersion !== evidence.sourceVersion
      )
        throw new SearchFailure("EVIDENCE_CHANGED");
      this.patch({
        preview: {
          bookmarkId,
          title: response.title,
          domain: response.domain,
          token,
          evidence: response.evidence,
          phase: "ready",
        },
      });
    } catch (cause) {
      if (live()) {
        const e = this.fail(cause, "SEARCH_UNAVAILABLE");
        if (!this.authFailure(e)) {
          const changed = [
            "EVIDENCE_CHANGED",
            "EVIDENCE_EXPIRED",
            "NOT_FOUND",
          ].includes(e.code);
          this.patch({
            preview: {
              bookmarkId,
              title,
              domain,
              token,
              phase: changed ? "changed" : "error",
              code: e.code,
            },
            changed: this.state.changed || changed,
            rejectedTokens: changed
              ? [...new Set([...(this.state.rejectedTokens ?? []), token])]
              : this.state.rejectedTokens,
          });
        }
      }
    } finally {
      this.controllers.delete(c);
    }
  }
  closePreview() {
    this.previewController?.abort();
    this.patch({ preview: undefined });
  }
  enterRoute(id: string, query: string) {
    if (this.routeId === id) return;
    this.findController?.abort();
    this.stopAsk();
    this.previewController?.abort();
    this.facetController?.abort();
    this.routeId = id;
    const record = this.routes.get(id);
    if (
      record &&
      record.state.ownerId === this.state.ownerId &&
      record.state.epoch === this.state.epoch
    ) {
      this.replace({
        ...record.state,
        routeEntered: true,
        online: this.state.online,
        history: this.state.history,
        historyError: this.state.historyError,
        capabilities: this.state.capabilities,
        capabilitiesCheckedAt: this.state.capabilitiesCheckedAt,
        capabilityPhase: this.state.capabilityPhase,
        capabilityError: this.state.capabilityError,
      });
      if (typeof window !== "undefined")
        requestAnimationFrame(() => window.scrollTo(0, record.scroll));
    } else {
      const {
        ownerId,
        epoch,
        auth,
        online,
        history,
        historyError,
        capabilities,
        capabilitiesCheckedAt,
        capabilityPhase,
        capabilityError,
      } = this.state;
      this.replace({
        ...empty(epoch, ownerId, auth),
        routeEntered: true,
        online,
        history,
        historyError,
        capabilities,
        capabilitiesCheckedAt,
        capabilityPhase,
        capabilityError,
        draft: query,
      });
      const replay = this.pendingReplay;
      this.pendingReplay = undefined;
      if (replay?.owner === ownerId && replay.epoch === epoch)
        void this.find(replay.intent, { route: false });
      else if (normalizeQuery(query))
        void this.find(
          { query, scope: { ...GLOBAL_SCOPE } },
          { history: false, route: false },
        );
    }
    void this.revalidateCapabilities();
  }
  leaveRoute(scroll: number) {
    this.findController?.abort();
    this.stopAsk();
    this.closePreview();
    this.closeFilters();
    if (this.routeId)
      this.routes.set(this.routeId, {
        state: {
          ...this.state,
          phase:
            this.state.phase === "loading"
              ? this.state.rows.length
                ? "ready"
                : "error"
              : this.state.phase,
        },
        scroll,
      });
    this.routeId = undefined;
    this.patch({ routeEntered: false });
  }
}
