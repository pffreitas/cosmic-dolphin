"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { useSearchSession } from "@/components/providers/search-provider";
import { intentKey, normalizeQuery, scopeLabel } from "@/lib/search/intent";
import { SearchV2Row } from "./search-v2-row";
import { SearchV2Answer, failureCopy } from "./search-v2-answer";
import { SearchFilters } from "./search-filters";
import { SearchPreview } from "./search-preview";

export const SEARCH_INPUT_ID = "search-query";
export function SearchView() {
  const { state, session } = useSearchSession(),
    router = useRouter();
  const routeOwner = React.useRef<string | null>(null);
  const mountedEntry = React.useRef<object | null>(null);
  React.useEffect(() => {
    if (state.auth !== "signed-in") {
      return;
    }
    const ownerChanged =
      routeOwner.current !== null && routeOwner.current !== state.ownerId;
    routeOwner.current = state.ownerId;
    const prior = window.history.state?.cdSearch;
    const foreignEntry =
      !!prior && (prior.owner !== state.ownerId || prior.epoch !== state.epoch);
    const incomingQuery =
      ownerChanged || foreignEntry
        ? ""
        : (new URL(window.location.href).searchParams.get("q") ?? "");
    if (ownerChanged || foreignEntry)
      window.history.replaceState(
        { ...window.history.state, cdSearch: undefined },
        "",
        "/search",
      );
    let id = window.history.state?.cdSearch?.id;
    if (
      !id ||
      window.history.state.cdSearch.owner !== state.ownerId ||
      window.history.state.cdSearch.epoch !== state.epoch
    ) {
      id = crypto.randomUUID();
      window.history.replaceState(
        {
          ...window.history.state,
          cdSearch: { id, owner: state.ownerId, epoch: state.epoch },
        },
        "",
      );
    }
    mountedEntry.current = {};
    session.enterRoute(id, incomingQuery);
    const pop = () => {
      session.leaveRoute(window.scrollY);
      const entry = window.history.state?.cdSearch;
      const nextId =
        entry?.owner === state.ownerId && entry?.epoch === state.epoch
          ? entry.id
          : crypto.randomUUID();
      if (entry?.id !== nextId)
        window.history.replaceState(
          {
            ...window.history.state,
            cdSearch: { id: nextId, owner: state.ownerId, epoch: state.epoch },
          },
          "",
        );
      session.enterRoute(
        nextId,
        entry && (entry.owner !== state.ownerId || entry.epoch !== state.epoch)
          ? ""
          : (new URL(window.location.href).searchParams.get("q") ?? ""),
      );
    };
    const refocus = () => {
      if (!document.hidden) void session.revalidateCapabilities();
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("focus", refocus);
    document.addEventListener("visibilitychange", refocus);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("focus", refocus);
      document.removeEventListener("visibilitychange", refocus);
      mountedEntry.current = null;
      const scroll = window.scrollY;
      queueMicrotask(() => {
        if (
          !mountedEntry.current &&
          session.getSnapshot().epoch === state.epoch
        )
          session.leaveRoute(scroll);
      });
    };
  }, [session, state.ownerId, state.epoch, state.auth]);
  function writeRoute() {
    const intent = session.getSnapshot().intent;
    const url = intent?.query
      ? `/search?q=${encodeURIComponent(intent.query)}`
      : "/search";
    window.history.replaceState(window.history.state, "", url);
  }
  function find() {
    void session.find();
    writeRoute();
  }
  function open(id: string) {
    session.leaveRoute(window.scrollY);
    router.push(`/bookmarks/${id}`);
  }
  if (state.auth === "unknown")
    return (
      <p role="status" className="mx-auto max-w-4xl type-body-sm text-fg-secondary">
        Checking your account…
      </p>
    );
  if (state.auth !== "signed-in")
    return (
      <div className="mx-auto max-w-xl py-12">
        <h1 className="type-page">
          Search your saved ideas
        </h1>
        <p className="my-4 type-body text-fg-secondary">
          Sign in to search your private library.
        </p>
        {state.historyError ? (
          <div role="status">
            <p className="type-body">{state.historyError}</p>
            <Button
              variant="secondary"
              className="min-h-11"
              onClick={() => void session.deleteHistory("retry")}
            >
              Retry deletion
            </Button>
          </div>
        ) : null}
        <Button
          variant="primary"
          className="min-h-11"
          onClick={() => router.push("/sign-in?redirect_to=%2Fsearch")}
        >
          Sign in
        </Button>
      </div>
    );
  if (!state.routeEntered) return <p role="status" className="type-body">Opening Search…</p>;
  const differs =
    !!state.intent && normalizeQuery(state.draft) !== state.intent.query;
  const active =
    state.answer?.phase === "preparing" || state.answer?.phase === "streaming";
  const canAsk =
    !!state.intent &&
    !!state.page &&
    !differs &&
    state.online &&
    !state.changed &&
    !active &&
    state.phase !== "loading" &&
    state.capabilities?.ask === "ready";
  const collection = state.facets.collections.find(
    (c) => c.id === state.scope.collectionId,
  );
  const limited = state.page?.coverage.status === "limited";
  return (
    <div className="mx-auto w-full max-w-6xl pb-8">
      <PageHeader
        title="Search"
        description={
          state.intent ? undefined : "Find a phrase, title or link in your saves."
        }
        className="mb-6"
      />
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          find();
        }}
        className="flex flex-wrap gap-2"
      >
        <label className="sr-only" htmlFor={SEARCH_INPUT_ID}>
          Search all your saves
        </label>
        <Input
          id={SEARCH_INPUT_ID}
          value={state.draft}
          onChange={(event) => session.setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing)
              event.preventDefault();
          }}
          aria-describedby={
            state.validation
              ? "search-validation"
              : differs
                ? "search-draft-notice"
                : undefined
          }
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Search your saved ideas"
          // cd-type-allow: iOS zooms a field under 16px
          className="h-12 min-w-0 flex-1 basis-48 text-[length:max(16px,1rem)]"
        />
        <Button type="submit" variant="primary" className="min-h-12">
          Find
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-12"
          onClick={() => {
            session.clear();
            writeRoute();
          }}
        >
          Clear
        </Button>
      </form>
      {state.validation ? (
        <p
          id="search-validation"
          role="alert"
          className="mt-2 type-body-sm text-fg-secondary"
        >
          {state.validation}
        </p>
      ) : null}
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 border-y border-line py-4">
        <div className="min-w-0">
          <p className="break-words type-body-sm font-medium">
            {scopeLabel(
              state.scope,
              collection?.path?.join(" › ") ?? collection?.label,
            )}
          </p>
          {state.intent ? (
            <p className="mt-1 break-words type-body-sm text-fg-secondary">
              Results for “{state.intent.query}”
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="min-h-11"
            icon={<SlidersHorizontal aria-hidden="true" />}
            onClick={() => session.openFilters()}
          >
            Filters
          </Button>
          <Button
            variant="secondary"
            className="min-h-11"
            disabled={!canAsk}
            onClick={() => void session.ask()}
          >
            {differs ? "Submit search first" : "Ask in this scope"}
          </Button>
        </div>
      </div>
      {differs ? (
        <p
          id="search-draft-notice"
          role="status"
          className="mb-5 type-body-sm text-fg-secondary"
        >
          Submit search first. Your draft has not been searched. Results
          {state.answer ? " and answer" : ""} still use “{state.intent?.query}”.
        </p>
      ) : null}
      {!state.online ? (
        <div role="status" className="mb-5 rounded-md border border-line p-4">
          <p className="type-body">
            Offline. Only previously loaded matches for this search are shown.
            Coverage may be incomplete or out of date.
          </p>
          <p className="mt-1 type-body-sm text-fg-secondary">
            Connect, then choose Retry search. Ask is available online.
          </p>
        </div>
      ) : state.phase === "offline" ? (
        <Button
          variant="secondary"
          className="mb-5 min-h-11"
          onClick={() => void session.refresh()}
        >
          Retry search
        </Button>
      ) : null}
      {state.online && state.capabilityPhase === "loading" ? (
        <p role="status" className="mb-5 type-body-sm text-fg-secondary">
          Checking Search availability…
        </p>
      ) : null}
      {state.online &&
      (state.capabilityError ||
        state.capabilities?.find === "unavailable" ||
        state.capabilities?.ask === "unavailable") ? (
        <div role="status" className="mb-5">
          <p className="type-body">
            {state.capabilityError
              ? failureCopy(state.capabilityError)
              : state.capabilities?.find === "unavailable"
                ? "Search is unavailable. Your query and scope are still here."
                : "Ask is unavailable. Your search and scope are still here."}
          </p>
          <Button
            variant="secondary"
            className="min-h-11"
            onClick={() => void session.loadCapabilities()}
          >
            Retry availability
          </Button>
        </div>
      ) : null}
      {!state.intent ? (
        <section aria-label="Recent searches" className="max-w-2xl pt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="type-title-2">
              Recent searches
            </h2>
            {state.history.length ? (
              <Button
                variant="ghost"
                className="min-h-11"
                onClick={() => void session.deleteHistory("clear")}
              >
                Clear recent searches
              </Button>
            ) : null}
          </div>
          {state.historyError ? (
            <div role="status">
              <p className="type-body">{state.historyError}</p>
              <Button
                variant="secondary"
                className="min-h-11"
                onClick={() => void session.deleteHistory("retry")}
              >
                Retry deletion
              </Button>
            </div>
          ) : state.history.length ? (
            <ul>
              {state.history.map((r) => (
                <li
                  key={intentKey(r.intent)}
                  className="flex items-center gap-3 border-b border-line py-3"
                >
                  <Button
                    variant="ghost"
                    className="min-h-11 min-w-0 flex-1 justify-start whitespace-normal text-left"
                    onClick={() => {
                      void session.replay(r.intent);
                      writeRoute();
                    }}
                  >
                    <span>
                      <span className="block break-words font-medium">
                        {r.intent.query}
                      </span>
                      <span className="block type-meta font-medium text-fg-secondary">
                        {scopeLabel(r.intent.scope)}
                      </span>
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    className="min-h-11"
                    aria-label={`Remove recent search ${r.intent.query}`}
                    onClick={() =>
                      void session.deleteHistory("remove", intentKey(r.intent))
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-body-sm text-fg-secondary">No recent searches.</p>
          )}
          <p className="mt-5 type-meta text-fg-tertiary">
            Up to 10 searches on this device for 30 days. Queries and filters
            only.
          </p>
        </section>
      ) : (
        <div
          className={`grid items-start gap-7 ${state.answer ? "lg:grid-cols-[minmax(0,1fr)_minmax(320px,.85fr)]" : "grid-cols-1"}`}
        >
          <section
            aria-label="Search results"
            className={state.answer ? "order-2 min-w-0 lg:order-1" : "min-w-0"}
          >
            <p className="mb-2 type-body-sm text-fg-secondary" role="status">
              {state.phase === "loading" ? "Finding matches… " : ""}
              {state.rows.length} {state.rows.length === 1 ? "save" : "saves"} loaded
            </p>
            {limited ? (
              <div role="status" className="my-4 border-l-2 border-accent pl-4">
                <p className="type-body font-medium">Search is limited</p>
                <p className="mt-1 type-body-sm text-fg-secondary">
                  Literal: {state.page?.coverage.literal}. Related:{" "}
                  {state.page?.coverage.semantic}.{" "}
                  {state.page?.coverage.unembeddedSaves
                    ? `${state.page.coverage.unembeddedSaves} saves have no current embeddings. `
                    : ""}
                  Coverage is incomplete.
                </p>
                <Button
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => void session.refresh()}
                >
                  Retry search
                </Button>
              </div>
            ) : null}
            {state.phase === "error" ? (
              <div
                role="status"
                className="my-4 rounded-md border border-line p-4"
              >
                <h2 className="type-title-2">
                  {state.changed
                    ? "Your results need a refresh"
                    : "Search is unavailable"}
                </h2>
                <p className="my-3 type-body-sm text-fg-secondary">
                  {failureCopy(state.error, state.retryAfter)}
                  {state.rows.length
                    ? " Previously loaded rows remain here."
                    : ""}
                </p>
                <Button
                  variant="primary"
                  className="min-h-11"
                  onClick={() =>
                    void (state.changed
                      ? session.refresh()
                      : state.moreFailed
                        ? session.more()
                        : session.refresh())
                  }
                >
                  {state.changed ? "Refresh results" : "Retry Find"}
                </Button>
                {state.error === "NOT_FOUND" ? (
                  <Button
                    variant="ghost"
                    className="min-h-11"
                    onClick={() => {
                      session.openFilters();
                    }}
                  >
                    Reset filters
                  </Button>
                ) : null}
              </div>
            ) : null}
            {state.rows.length ? (
              <ul>
                {state.rows.map((hit) => (
                  <SearchV2Row
                    key={hit.bookmarkId}
                    hit={hit}
                    evidenceRejected={state.rejectedTokens?.includes(
                      hit.evidence.evidenceToken,
                    )}
                    onOpen={() => open(hit.bookmarkId)}
                    onPreview={() =>
                      void session.preview(
                        hit.bookmarkId,
                        hit.title,
                        hit.domain,
                        hit.evidence,
                      )
                    }
                  />
                ))}
              </ul>
            ) : state.phase === "ready" && !limited ? (
              <div className="py-10">
                <h2 className="type-title-2">
                  No matches in this scope
                </h2>
                <p className="my-3 type-body-sm text-fg-secondary">
                  Try different words or adjust your filters.
                </p>
                <Button
                  variant="secondary"
                  className="min-h-11"
                  onClick={() =>
                    document.getElementById(SEARCH_INPUT_ID)?.focus()
                  }
                >
                  Edit search
                </Button>
              </div>
            ) : state.phase === "offline" ? (
              <p className="type-body">No previously loaded matches. Other saves may match online.</p>
            ) : null}
            {state.page?.hasMore && !state.changed ? (
              <Button
                variant="secondary"
                className="mt-5 min-h-11"
                disabled={!state.online || state.phase === "loading"}
                onClick={() => void session.more()}
              >
                Load more matches
              </Button>
            ) : state.phase === "ready" && !limited && state.rows.length ? (
              <p className="mt-5 type-body-sm text-fg-tertiary">
                All available matches in this scope are loaded.
              </p>
            ) : null}
          </section>
          {state.answer ? (
            <div className="order-1 min-w-0 lg:order-2">
              <SearchV2Answer
                answer={state.answer}
                online={state.online}
                canRetry={canAsk}
                onStop={() => session.stopAsk()}
                onRetry={() => void session.ask()}
                onRemove={() => session.removeAnswer()}
                onPreview={(source, evidence) =>
                  void session.preview(
                    source.bookmarkId,
                    source.title,
                    source.domain,
                    evidence,
                  )
                }
              />
              {state.changed ? (
                <Button
                  variant="secondary"
                  className="mt-4 min-h-11"
                  onClick={() => void session.refresh()}
                >
                  Refresh results
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
      <SearchFilters />
      <SearchPreview onOpen={open} />
    </div>
  );
}
