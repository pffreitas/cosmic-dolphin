"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import type { SearchHitV2 } from "@cosmic-dolphin/api-client";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { useCommandDialog } from "@/components/providers/command-dialog-provider";
import { useSearchSession } from "@/components/providers/search-provider";
import { SearchClientAPI } from "@/lib/api/search-client";
import {
  GLOBAL_SCOPE,
  normalizeQuery,
  queryError,
  intentKey,
} from "@/lib/search/intent";
import { SearchFailure } from "@/lib/search/stream";
import { failureCopy } from "@/components/search/search-v2-answer";
import { openSaveDialog } from "@/lib/chrome-actions";

export function GlobalCommandDialog() {
  const { state } = useSearchSession(),
    { open, setOpen } = useCommandDialog();
  return (
    <Launcher
      key={`${state.epoch}:${open}`}
      open={open}
      onClose={() => setOpen(false)}
    />
  );
}
function Launcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter(),
    { state, session } = useSearchSession();
  const [draft, setDraft] = React.useState(""),
    [rows, setRows] = React.useState<SearchHitV2[]>([]);
  const [phase, setPhase] = React.useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [error, setError] = React.useState<string>(),
    [limited, setLimited] = React.useState(false),
    [retry, setRetry] = React.useState(0);
  const generation = React.useRef(0);
  const query = normalizeQuery(draft),
    validation = queryError(query);
  React.useEffect(() => {
    if (
      !open ||
      !query ||
      validation ||
      state.auth !== "signed-in" ||
      !state.online
    )
      return;
    const c = new AbortController(),
      authority = session.authority(c);
    if (!authority) return;
    const issued = generation.current,
      a = {
        ...authority,
        current: () => authority.current() && generation.current === issued,
      };
    const timer = setTimeout(() => {
      setPhase("loading");
      void SearchClientAPI.query(
        a,
        { query, scope: { ...GLOBAL_SCOPE } },
        undefined,
        "literal",
        5,
      ).then(
        (page) => {
          if (!a.current() || c.signal.aborted) return;
          if (
            intentKey(page.intent) !== intentKey({ query, scope: GLOBAL_SCOPE })
          ) {
            setPhase("error");
            setError("INVALID_RESPONSE");
            return;
          }
          setRows(page.hits);
          setLimited(page.coverage.status === "limited");
          setPhase("ready");
        },
        (cause) => {
          if (!a.current() || c.signal.aborted) return;
          const e =
            cause instanceof SearchFailure
              ? cause
              : new SearchFailure("SEARCH_UNAVAILABLE");
          if (e.code === "AUTH_REQUIRED") session.setOwner(null, "signed-out");
          else {
            setError(e.code);
            setPhase("error");
          }
        },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [open, query, validation, state.auth, state.online, session, retry]);
  function go(href: string) {
    onClose();
    router.push(href);
  }
  return (
    <CommandDialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
      label="Search all your saves"
      shouldFilter={false}
    >
      <CommandInput
        value={draft}
        onValueChange={(value) => {
          generation.current++;
          setDraft(value);
          setRows([]);
          setError(undefined);
          setLimited(false);
          setPhase("idle");
        }}
        placeholder="Search your saved ideas"
        aria-label="Search all your saves"
      />
      <CommandList>
        {state.auth === "unknown" ? (
          <CommandItem disabled>Checking your account…</CommandItem>
        ) : state.auth !== "signed-in" ? (
          <CommandItem onSelect={() => go("/sign-in?redirect_to=%2Fsearch")}>
            Sign in to search your saves
          </CommandItem>
        ) : (
          <>
            {validation ? (
              <CommandItem disabled>{validation}</CommandItem>
            ) : null}
            {query && !validation ? (
              <CommandGroup heading="Find">
                <CommandItem
                  className="min-h-11"
                  onSelect={() => go(`/search?q=${encodeURIComponent(query)}`)}
                >
                  See all matches for “{query}”
                </CommandItem>
              </CommandGroup>
            ) : null}
            {!state.online ? (
              <CommandItem disabled>
                Offline. Navigation is available; Find needs a connection.
              </CommandItem>
            ) : phase === "loading" ? (
              <CommandItem disabled>Finding literal matches…</CommandItem>
            ) : phase === "error" ? (
              <CommandGroup heading="Search is unavailable">
                <CommandItem disabled>{failureCopy(error)}</CommandItem>
                <CommandItem
                  className="min-h-11"
                  onSelect={() => setRetry((n) => n + 1)}
                >
                  Retry preview
                </CommandItem>
              </CommandGroup>
            ) : query && phase === "ready" ? (
              <CommandGroup
                heading={limited ? "Limited preview" : "Literal matches"}
              >
                {rows.length ? (
                  rows.map((hit) => (
                    <CommandItem
                      key={hit.bookmarkId}
                      value={hit.bookmarkId}
                      onSelect={() => go(`/bookmarks/${hit.bookmarkId}`)}
                      className="min-h-11"
                    >
                      <span className="min-w-0">
                        <span className="block whitespace-normal break-words font-serif text-lg">
                          {hit.title || hit.domain}
                        </span>
                        <span className="block text-xs text-fg-secondary">
                          {hit.domain} · Open save
                        </span>
                      </span>
                    </CommandItem>
                  ))
                ) : (
                  <CommandItem disabled>
                    {limited
                      ? "No preview hits. Search is limited."
                      : "No literal preview hits. See all matches to search further."}
                  </CommandItem>
                )}
              </CommandGroup>
            ) : null}
            {!query && state.history.length && !state.historyError ? (
              <CommandGroup heading="Recent searches">
                {state.history.map((r) => (
                  <CommandItem
                    key={intentKey(r.intent)}
                    className="min-h-11"
                    onSelect={() => {
                      session.queueReplay(r.intent);
                      go("/search");
                    }}
                  >
                    {r.intent.query}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </>
        )}
        <CommandGroup heading="Navigation">
          <CommandItem className="min-h-11" onSelect={() => go("/")}>
            Home
          </CommandItem>
          <CommandItem className="min-h-11" onSelect={() => go("/my/library")}>
            Library
          </CommandItem>
          <CommandItem className="min-h-11" onSelect={() => go("/explore")}>
            Explore
          </CommandItem>
          <CommandItem
            className="min-h-11"
            onSelect={() => {
              onClose();
              openSaveDialog();
            }}
          >
            Save a link
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
