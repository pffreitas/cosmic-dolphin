"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  FileText,
  FolderTree,
  Inbox,
  Link2,
  MoreHorizontal,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { FeedScope } from "@cosmic-dolphin/api-client";
import { useStore } from "react-redux";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import { focusRing } from "@/components/ui/focus-ring";
import { useToast } from "@/components/ui/toast";
import { useCaptureToast } from "@/components/bookmark/capture-toast";
import { CommentDrawer } from "@/components/social/comment-drawer";
import { isCaptureUrl } from "@/lib/capture";
import { FeedClientAPI } from "@/lib/api/feed-client";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import type { RootState } from "@/lib/store";
import { saveCapture } from "@/lib/store/slices/bookmarksSlice";
import {
  accountRendered,
  expansionToggled,
  homeScopeEntered,
  nextHomeSequence,
  resolveHomeHeart,
  selectExpandedKeys,
  selectLikeRecord,
  setHomeLike,
  type HomeHeart,
} from "@/lib/store/slices/homeSlice";

import { SavingNow, SavingRow } from "./saving-now";
import { PendingCaptureRow } from "@/components/bookmark/pending-captures";
import {
  FEED_SCOPES,
  feedEmptyCopy,
  feedHref,
  formatEditionDate,
  formatUpdatedAt,
  greetingFor,
  greetingName,
  scopeOrderCopy,
} from "./feed-data";
import {
  dedupeHomeEntries,
  homeRows,
  toHomeEntries,
  type HomeBookmarkEntry,
  type HomeEntry,
  type HomeSectionEntry,
} from "./home-data";
import { HomeBookmarkRow, HomeDigestRow, HomeRowSkeleton } from "./home-row";
import { HomeRail, HomeRailProps, HomeRailSkeleton, PickUp } from "./home-rail";
import { HomeShelf } from "./home-shelf";

/**
 * Home — `/my/dashboard`, docs/design-system/pages.md § Home.
 *
 * **The morning edition.** One 1100px column that reads top-down: the edition
 * header (date, greeting, how this scope is ordered, the scope control), what
 * is *Saving now*, what to *Pick up where you left off*, and then the feed —
 * one list of text rows (docs/specs/2026-11-27-headline-brief-home.md), with
 * digests as AI callouts — beside a 260px rail that is **gone entirely below 900px**.
 * That last one is a promise as well as a breakpoint: nothing in the rail is
 * unique, so a narrow window costs the reader a shortcut and never a
 * destination.
 *
 * Three things in here exist because of the hydration trap, and all three
 * would be invisible if they were wrong: the page would screenshot perfectly
 * and every control on it would be dead.
 *
 *  - **"Updated n min ago", the date and the greeting** are the reader's
 *    clock, which does not exist during the server pass. They render only
 *    after mount, into lines that already hold their height.
 *  - **The offline strip** reads `navigator.onLine`, which the server cannot
 *    know. Same guard.
 *  - **Relative times on the rows** are formatted on the server, once, in
 *    `feed-data.ts`, and carried through as strings.
 */

const PAGE_SIZE = 20;

export interface HomeViewProps {
  scope: FeedScope;
  /** The signed-in account this page was rendered for. */
  viewerId: string;
  entries: HomeEntry[];
  nextCursor?: string;
  /** When the ranking was computed. Drives the meta line. */
  computedAt: Date;
  /** The feed request failed. An inline panel — never instead of the page. */
  error?: string;
  /**
   * The reader has no saves at all. Distinct from an empty scope: one is a
   * person who has not started, the other is a filter with nothing behind it,
   * and the same "nothing here" would be wrong for both.
   */
  newUser: boolean;
  rail: HomeRailProps;
  /**
   * Server-ordered shelves above the ranked list, For you only. A ranked row
   * already on a shelf is not repeated below it.
   */
  sections?: HomeSectionEntry[];
  /** The reader's display name, for the greeting. */
  readerName?: string;
  /** Suppresses every network call — the states gallery and the tests. */
  offline?: boolean;
  /**
   * Forces the offline strip on.
   *
   * The real condition is `navigator.onLine`, which a developer with a working
   * connection cannot reach and which no fixture can set. Without this the
   * offline state would be the one state in the gallery that is described
   * rather than shown — and the states nobody can see are exactly the ones
   * that rot.
   */
  forceOffline?: boolean;
}

/* ---------------------------------------------------------------------------
   Layout
   --------------------------------------------------------------------------- */

/**
 * The page and its grid, in one place so the fallback and the view cannot
 * drift.
 *
 * `min-[900px]` rather than a Tailwind screen: 900 is where 720 + 40 + 260
 * stops fitting with page padding, which is a fact about this page and not
 * about the breakpoint scale.
 */
const EDITION = "mx-auto flex w-full max-w-[1100px] flex-col gap-7 pb-10 pt-4";

const HOME_GRID = cn(
  "grid grid-cols-1 gap-10 border-t border-line pt-7",
  "min-[900px]:grid-cols-[minmax(0,720px)_260px] min-[900px]:justify-between",
);

const FEED_COLUMN = "flex min-w-0 flex-col [container-type:inline-size]";

/* ---------------------------------------------------------------------------
   The edition header
   --------------------------------------------------------------------------- */

/**
 * Date, greeting, how this scope is ordered, and the scope control.
 *
 * Everything clock-shaped arrives one paint after hydration (see the note at
 * the top of this file), so every line here reserves its height up front: a
 * header that grows into existence would push the whole edition down under
 * the reader's cursor. Before mount the greeting is a plain "Hello" — true at
 * any hour — rather than an empty heading a screen reader would skip.
 */
function EditionHeader({
  scope,
  onScopeChange,
  readerName,
  now,
  updated,
}: {
  scope: FeedScope;
  onScopeChange?: (scope: FeedScope) => void;
  readerName?: string;
  /** The reader's clock. Absent during the server pass. */
  now?: Date;
  updated?: string;
}) {
  const name = greetingName(readerName);
  const greeting = now ? greetingFor(now) : "Hello";

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="m-0 min-h-[14px] nums font-sans text-[13px] font-medium leading-none text-fg-tertiary">
          {now ? formatEditionDate(now) : null}
        </p>
        <h1 className="m-0 font-serif text-[34px] font-semibold leading-[1.12] tracking-[-.022em] text-fg max-[640px]:text-[28px]">
          {name ? `${greeting}, ${name}` : greeting}
        </h1>
        <p
          className="m-0 min-h-5 font-sans text-[13.5px] leading-[1.5] text-fg-secondary"
          aria-live="off"
        >
          {scopeOrderCopy(scope)}
          {/* Kept whole, so a narrow screen never strands "min ago" alone. */}
          {updated ? (
            <span className="whitespace-nowrap">
              {` · ${updated.charAt(0).toLowerCase()}${updated.slice(1)}`}
            </span>
          ) : null}
        </p>
      </div>
      <Segmented
        aria-label="Feed scope"
        value={scope}
        onValueChange={(value) => onScopeChange?.(value as FeedScope)}
      >
        {FEED_SCOPES.map((option) => (
          <SegmentedItem key={option.value} value={option.value}>
            {option.label}
          </SegmentedItem>
        ))}
      </Segmented>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   The overflow menu — the feedback surface
   --------------------------------------------------------------------------- */

function FeedbackMenu({
  entry,
  onNotInterested,
  onFewerFromDomain,
  onMuteTopic,
}: {
  entry: HomeBookmarkEntry;
  onNotInterested: () => void;
  onFewerFromDomain: () => void;
  onMuteTopic: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={`More actions for ${entry.title}`}
          className="max-[640px]:size-11 [@media(pointer:coarse)]:size-11"
        >
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onNotInterested}>
          <Ban aria-hidden="true" />
          Not interested
        </DropdownMenuItem>
        {entry.domain ? (
          <DropdownMenuItem onSelect={onFewerFromDomain}>
            <Ban aria-hidden="true" />
            Fewer from {entry.domain}
          </DropdownMenuItem>
        ) : null}
        {entry.muteTopic ? (
          <DropdownMenuItem onSelect={onMuteTopic}>
            <VolumeX aria-hidden="true" />
            Mute “{entry.muteTopic}”
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------------------------------------------------------------------------
   Saving now
   --------------------------------------------------------------------------- */

/**
 * Every save in flight: the reader's optimistic captures (the omnibox's
 * pastes, newest first) and the feed's own `pending` items.
 *
 * A capture the server has accepted is also, one refresh later, a pending
 * item in the feed — the same save twice. The capture wins: it is the row the
 * reader watched appear, and it carries the Retry and Dismiss the feed row
 * does not.
 */
function SavingNowStrip({ pending, ownerId }: { pending: HomeBookmarkEntry[]; ownerId: string }) {
  const allCaptures = useAppSelector((state) => state.bookmarks.captures);
  const captures = allCaptures.filter(capture => capture.ownerId === ownerId);
  const captured = new Set(
    captures.map((capture) => capture.bookmarkId).filter(Boolean),
  );

  return (
    <SavingNow>
      {captures.map((capture) => (
        <PendingCaptureRow key={capture.id} capture={capture} compact />
      ))}
      {pending
        .filter((entry) => !captured.has(entry.bookmarkId))
        .map((entry) => (
          <SavingRow
            key={entry.key}
            href={entry.href ?? `/bookmarks/${entry.bookmarkId}`}
            title={entry.title}
            domain={entry.domain ?? ""}
            faviconUrl={entry.faviconUrl}
            timestamp={entry.savedAt}
            steps={entry.steps}
          />
        ))}
    </SavingNow>
  );
}

/* ---------------------------------------------------------------------------
   The new-user hero
   --------------------------------------------------------------------------- */

/** The three sources the hero offers. Examples, not endorsements. */
const SUGGESTED_SOURCES = [
  { label: "every.to", url: "https://every.to" },
  { label: "stratechery.com", url: "https://stratechery.com" },
  { label: "arxiv.org", url: "https://arxiv.org" },
];

/**
 * Empty (new user) — a display-size hero whose primary action *is* the URL
 * field, not a button that opens a dialog containing one.
 *
 * The rail is not rendered beside it: there is nothing to continue reading,
 * no topics, and nobody followed, and three empty sections next to "Save your
 * first link" would be a page apologising three times.
 */
function NewUserHero({ offline, ownerId, compact = false }: { offline: boolean; ownerId: string; compact?: boolean }) {
  const dispatch = useAppDispatch();
  const announce = useCaptureToast();
  const { toast } = useToast();
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const [url, setUrl] = React.useState("");
  const [invalid, setInvalid] = React.useState(false);

  async function submit(candidate: string) {
    if (!isCaptureUrl(candidate)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);

    if (offline) {
      setUrl("");
      return;
    }

    setUrl("");
    const result = await dispatch(saveCapture({ url: candidate, ownerId }));
    if (!alive.current) return;
    if (saveCapture.fulfilled.match(result)) {
      announce(result.payload);
      return;
    }
    // The URL goes back in the field. A save that did not happen is a "not
    // yet", and throwing the paste away would make it a "no".
    setUrl(candidate);
    toast({
      title: "Couldn't save that",
      description: "The link is still in the field. Try again.",
      variant: "danger",
    });
  }

  const saveForm = <>
        <form
          className="flex w-full max-w-[520px] flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(url);
          }}
        >
          <Input
            className="h-10 min-w-0 flex-1"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              if (invalid) setInvalid(false);
            }}
            placeholder="https://"
            aria-label="Link to save"
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "home-hero-url-error" : undefined}
            inputMode="url"
            autoComplete="off"
          />
          <Button type="submit" variant="primary" size="lg">
            Save link
          </Button>
        </form>

        {invalid ? (
          <p
            id="home-hero-url-error"
            className="m-0 font-sans text-[12.5px] leading-[1.4] text-[color:var(--cd-danger)]"
          >
            That doesn&apos;t look like a link. It needs a domain, like
            example.com/article.
          </p>
        ) : null}

</>;
  if (compact) return <div className="flex flex-col gap-3">{saveForm}</div>;

  return (
    <div className="grid items-center gap-12 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:py-16">
      <div className="flex flex-col items-start gap-6">
        <div className="flex max-w-[40ch] flex-col gap-3">
          <h1 className="m-0 font-serif text-[44px] font-semibold leading-[1.06] tracking-[-.028em] text-fg max-[640px]:text-[34px]">
            Save your first link.
          </h1>
          <p className="m-0 font-sans text-[15px] leading-[1.6] text-fg-secondary">
            Paste a URL and it is yours in a second — summarised, tagged and
            filed while you carry on. Home fills in as you save.
          </p>
        </div>

        {saveForm}

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">
            Try one of these
          </span>
          {SUGGESTED_SOURCES.map((source) => (
            <button
              key={source.url}
              type="button"
              onClick={() => setUrl(source.url)}
              className={cn(
                "inline-flex min-h-8 items-center rounded-pill border border-line bg-bg-subtle px-3",
                "font-sans text-[12.5px] leading-none text-fg-secondary",
                "transition-colors duration-cd-fast ease-cd hover:bg-bg-inset hover:text-fg",
                focusRing,
              )}
            >
              {source.label}
            </button>
          ))}
        </div>
      </div>

      <ol
        aria-label="What happens when you save"
        className="m-0 flex list-none flex-col gap-0 rounded-lg border border-line bg-bg-subtle p-0"
      >
        {FIRST_SAVE_STEPS.map(({ Icon, title, body }, index) => (
          <li
            key={title}
            className="flex gap-4 border-b border-line px-5 py-4 last:border-b-0"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line bg-bg-panel text-accent">
              <Icon aria-hidden="true" className="size-4 [stroke-width:1.7]" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-sans text-[13.5px] font-semibold text-fg">
                <span className="nums text-fg-tertiary">{index + 1}.</span>{" "}
                {title}
              </span>
              <span className="font-sans text-[13px] leading-[1.5] text-fg-secondary">
                {body}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The new-user hero's sequence: what a first paste sets in motion. */
const FIRST_SAVE_STEPS = [
  {
    Icon: Link2,
    title: "It lands in your library",
    body: "A row appears the moment you paste — readable before anything else happens.",
  },
  {
    Icon: FileText,
    title: "Cosmic writes a brief",
    body: "A short summary and the points worth keeping, naming the page it came from.",
  },
  {
    Icon: FolderTree,
    title: "It gets filed, and Home fills in",
    body: "Collections form as you save; move anything and it stays where you put it.",
  },
] as const;

/* ---------------------------------------------------------------------------
   The view
   --------------------------------------------------------------------------- */

const noSubscription = () => () => {};

/** False for the server pass and hydration, true afterwards and on client mounts. */
function useHydrated(): boolean {
  return React.useSyncExternalStore(noSubscription, () => true, () => false);
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

export function HomeView(props: HomeViewProps) {
  const epoch = useAppSelector(state => state.home.ownerEpoch);
  return <HomeEdition key={`${props.viewerId}:${props.scope}:${epoch}`} {...props} />;
}

type HomeReadLease = { inputsVersion: number; ownerEpoch: number; scopeGeneration: number };
type HomeReadError = { kind: "server" | "page"; message: string };

function HomeEdition({
  scope,
  viewerId,
  entries: initialEntries,
  nextCursor: initialCursor,
  computedAt,
  error,
  newUser,
  rail,
  sections = [],
  readerName,
  offline = false,
  forceOffline = false,
}: HomeViewProps) {
  const router = useRouter();
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const { toast } = useToast();
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const hydrated = useHydrated();

  useIsomorphicLayoutEffect(() => {
    dispatch(accountRendered(viewerId));
    dispatch(homeScopeEntered({ ownerId: viewerId, scope }));
  }, [dispatch, viewerId, scope]);
  const expandedKeys = useAppSelector((state) => selectExpandedKeys(state, viewerId, scope));
  const homeState = useAppSelector((state) => state.home);
  const expanded = React.useMemo(() => new Set(hydrated ? expandedKeys : []), [hydrated, expandedKeys]);
  const heartFor = (entry: HomeEntry): HomeHeart =>
    resolveHomeHeart(entry.like, entry.readSeq, hydrated ? selectLikeRecord({ home: homeState }, viewerId, entry.key) : undefined, homeState.scopeGeneration);

  const [acceptedEntries, setAcceptedEntries] = React.useState(initialEntries);
  const [storedEntries, setEntries] = React.useState<HomeEntry[]>(initialEntries);
  const removals = React.useRef(new Map<number, { matches: (entry: HomeEntry) => boolean; pending: boolean }>());
  const [removalFilters, setRemovalFilters] = React.useState<((entry: HomeEntry) => boolean)[]>([]);
  const withoutRemoved = React.useCallback((items: HomeEntry[]) => items.filter(entry => !Array.from(removals.current.values()).some(removal => removal.matches(entry))), []);
  const entries = storedEntries.filter(entry => !removalFilters.some(matches => matches(entry)));
  const latestEntries = React.useRef(storedEntries);
  useIsomorphicLayoutEffect(() => { latestEntries.current = storedEntries; }, [storedEntries]);
  const captures = useAppSelector(state => state.bookmarks.captures);
  const hasActiveCaptures = captures.some(capture => capture.ownerId === viewerId);
  const [cursor, setCursor] = React.useState<string | undefined>(initialCursor);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [pageError, setPageError] = React.useState<HomeReadError | undefined>(error ? { kind: "server", message: error } : undefined);
  const [commentsFor, setCommentsFor] =
    React.useState<HomeBookmarkEntry | null>(null);
  const inputsVersion = React.useRef(0);
  const actionVersion = React.useRef(0);
  const [recovering, setRecovering] = React.useState(false);
  const [serverRead, setServerRead] = React.useState<HomeReadLease | null>(null);
  useIsomorphicLayoutEffect(() => { inputsVersion.current += 1; }, [initialEntries]);
  const acceptsRead = React.useCallback((lease: HomeReadLease) => {
    const current = store.getState().home;
    return alive.current && inputsVersion.current === lease.inputsVersion && current.ownerId === viewerId &&
      current.ownerEpoch === lease.ownerEpoch && current.scopeGeneration === lease.scopeGeneration;
  }, [store, viewerId]);
  if (acceptedEntries !== initialEntries) {
    setAcceptedEntries(initialEntries);
    if (!error) {
      setEntries(initialEntries);
      setCursor(initialCursor);
    }
    setPageError(error ? { kind: "server", message: error } : undefined);
    setLoadingMore(false);
    setServerRead(null);
  }


  /**
   * The one flag that gates everything the server cannot know.
   *
   * `next-themes`' resolved theme, `navigator.onLine`, and any difference of
   * two clocks all belong behind it. Branching on them during render is what
   * makes React abandon hydration — and a page whose hydration was abandoned
   * looks completely correct and does nothing at all.
   */
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const [browserOffline, setBrowserOffline] = React.useState(false);
  React.useEffect(() => {
    const sync = () => setBrowserOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const isOffline = forceOffline || (mounted && browserOffline);

  React.useEffect(() => {
    const current = store.getState().home;
    const needsRead = initialEntries.some(entry => entry.readSeq === undefined && current.likes[entry.key]?.ownerEpoch === current.ownerEpoch);
    if (!hydrated || offline || isOffline || !navigator.onLine || current.ownerId !== viewerId || !needsRead) return;
    const lease = { inputsVersion: inputsVersion.current, ownerEpoch: current.ownerEpoch, scopeGeneration: current.scopeGeneration };
    const readSeq = nextHomeSequence();
    let active = true;
    setServerRead(lease);
    void FeedClientAPI.page({ scope, limit: PAGE_SIZE }, viewerId).then(page => {
      if (!active || !acceptsRead(lease)) return;
      setEntries(toHomeEntries(page.items ?? [], new Date(), readSeq));
      setCursor(page.nextCursor);
      setPageError(undefined);
    }, () => {
      if (active && acceptsRead(lease)) setPageError({ kind: "server", message: "The feed couldn't be refreshed." });
    }).finally(() => {
      if (active && acceptsRead(lease)) setServerRead(null);
    });
    return () => { active = false; };
  }, [initialEntries, hydrated, offline, isOffline, scope, viewerId, store, acceptsRead]);

  // Recomputed on a timer as well as on a render, so a tab left open does not
  // keep claiming the ranking is one minute old an hour later.
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // The reader's clock, for the date and the greeting. Same mounted gate, same
  // tick: an edition left open past noon should stop saying "Good morning".
  const readerNow = React.useMemo(
    () => (mounted ? new Date() : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mounted, tick],
  );

  const updatedLabel = React.useMemo(
    () => (mounted ? formatUpdatedAt(computedAt, new Date()) : ""),
    // `tick` is the dependency that matters; `computedAt` changes on a refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mounted, computedAt, tick],
  );

  const sentinelRef = React.useRef<HTMLDivElement | null>(null);

  const loadMore = React.useCallback(async () => {
    if (!cursor || loadingMore || serverRead || offline || isOffline) return;
    const current = store.getState().home;
    if (current.ownerId !== viewerId) return;
    const lease = { inputsVersion: inputsVersion.current, ownerEpoch: current.ownerEpoch, scopeGeneration: current.scopeGeneration };
    setLoadingMore(true);
    try {
      const readSeq = nextHomeSequence();
      const page = await FeedClientAPI.page({
        scope,
        cursor,
        limit: PAGE_SIZE,
      }, viewerId);
      if (!acceptsRead(lease)) return;
      const next = toHomeEntries(page.items ?? [], new Date(), readSeq);
      setEntries((current) => dedupeHomeEntries([...current, ...next]));
      setCursor(page.nextCursor);
      setPageError(undefined);
    } catch {
      // Inline, under the items that are already on screen. The page the
      // reader has does not go away because the page after it did not arrive.
      if (acceptsRead(lease)) setPageError({ kind: "page", message: "The next page didn't arrive." });
    } finally {
      if (acceptsRead(lease)) setLoadingMore(false);
    }
  }, [cursor, loadingMore, serverRead, offline, isOffline, scope, viewerId, store, acceptsRead]);

  /**
   * Infinite scroll — a skeleton item as the sentinel, and no pagination
   * controls anywhere (docs/functional-spec/05-feed.md § Delivery).
   *
   * The observer watches the skeleton itself rather than a zero-height
   * tripwire, so the thing that triggers the next page is the same thing that
   * tells the reader a page is coming.
   */
  React.useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !cursor) return;

    const observer = new IntersectionObserver(
      (records) => {
        if (records.some((record) => record.isIntersecting)) void loadMore();
      },
      // A screenful of warning, so the skeleton is usually replaced before it
      // is read rather than after.
      { rootMargin: "600px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  /**
   * Feedback, applied to the list on screen before it is sent.
   *
   * The deliverable's word is *visibly*: the row goes now, and the ranker
   * agrees with the screen on the next request. A failure puts the rows back
   * and says so — a menu that quietly did nothing would be worse than no menu.
   */
  const sendFeedback = React.useCallback(
    async (options: {
      matches: (entry: HomeEntry) => boolean;
      send: () => Promise<unknown>;
      title: string;
    }) => {
      const currentOwner = store.getState().home;
      const lease = { inputsVersion: inputsVersion.current, ownerEpoch: currentOwner.ownerEpoch, scopeGeneration: currentOwner.scopeGeneration };
      const acceptsAction = () => {
        const current = store.getState().home;
        return alive.current && current.ownerId === viewerId && current.ownerEpoch === lease.ownerEpoch && current.scopeGeneration === lease.scopeGeneration;
      };
      const removed = entries.filter(options.matches);
      if (removed.length === 0) return;
      const sourceOrder = latestEntries.current;
      const version = ++actionVersion.current;
      removals.current.set(version, { matches: options.matches, pending: true });
      setRemovalFilters(Array.from(removals.current.values(), removal => removal.matches));
      setRecovering(true);
      let succeeded = false;
      try {
        if (!offline) await options.send();
        if (!acceptsAction()) return;
        succeeded = true;
        toast({ title: options.title });
      } catch {
        if (!acceptsAction()) return;
        removals.current.delete(version);
        const restored = [...latestEntries.current];
        for (const row of removed) {
          if (!restored.some(entry => entry.key === row.key)) restored.splice(Math.min(sourceOrder.findIndex(entry => entry.key === row.key), restored.length), 0, row);
        }
        latestEntries.current = restored;
        setEntries(restored);
        setRemovalFilters(Array.from(removals.current.values(), removal => removal.matches));
        toast({ title: "That didn't reach the ranker", description: "Nothing was changed. Try again.", variant: "danger" });
      } finally {
        const removal = removals.current.get(version);
        if (removal) removal.pending = false;
        if (acceptsAction() && !Array.from(removals.current.values()).some(item => item.pending)) {
          const generation = actionVersion.current;
          const refillInputs = inputsVersion.current;
          const ownsRecovery = () => acceptsAction() && generation === actionVersion.current;
          const accepts = () => ownsRecovery() && refillInputs === inputsVersion.current;
          if (!offline && scope === FeedScope.ForYou && !withoutRemoved(latestEntries.current).some(entry => entry.kind === "bookmark" && !entry.processing)) {
            try {
              const page = await FeedClientAPI.page({ scope, limit: PAGE_SIZE }, viewerId);
              if (!accepts()) return;
              setEntries(toHomeEntries(page.items ?? [], new Date(), nextHomeSequence()));
              setCursor(page.nextCursor);
              setPageError(undefined);
            } catch {
              if (accepts()) setPageError({ kind: "server", message: "The feed couldn't be refreshed." });
            } finally {
              if (ownsRecovery()) setRecovering(false);
            }
          } else {
            setRecovering(false);
            if (succeeded && !offline) router.refresh();
          }
        }
      }
    },
    [entries, offline, router, toast, scope, viewerId, store, withoutRemoved],
  );

  const notInterested = (entry: HomeBookmarkEntry) =>
    void sendFeedback({
      matches: (candidate) =>
        candidate.kind === "bookmark" &&
        candidate.bookmarkId === entry.bookmarkId,
      send: () => FeedClientAPI.notInterested(entry.bookmarkId, viewerId),
      title: "You won't see that again",
    });

  const fewerFromDomain = (entry: HomeBookmarkEntry) => {
    const domain = entry.domain;
    if (!domain) return;
    void sendFeedback({
      // Every row from that domain, not only the one the menu was opened on.
      // "Fewer from this domain" that removed one item would be indisputably
      // true and completely useless.
      matches: (candidate) =>
        candidate.kind === "bookmark" && candidate.domain === domain,
      send: () => FeedClientAPI.fewerFromDomain(domain, viewerId),
      title: `Fewer from ${domain}`,
    });
  };

  const muteTopic = (entry: HomeBookmarkEntry) => {
    const topic = entry.muteTopic;
    if (!topic) return;
    const lowered = topic.toLowerCase();
    void sendFeedback({
      matches: (candidate) =>
        candidate.kind === "bookmark" &&
        candidate.tags.some((tag) => tag.toLowerCase() === lowered),
      send: () => FeedClientAPI.muteTopic(topic, viewerId),
      title: `Muted “${topic}”`,
    });
  };

  if (hydrated && homeState.ownerId !== viewerId) return <HomeFallback scope={scope} />;

  // A reader with no saves at all gets the hero and no rail. An empty *scope*
  // is a different thing and keeps both the control and the rail.
  if (newUser && !hasActiveCaptures && entries.length === 0 && !pageError && !recovering) {
    return (
      <div className="px-6 py-6 max-[640px]:px-0">
        <div className="mx-auto w-full max-w-[1100px]">
          <NewUserHero offline={offline || isOffline} ownerId={viewerId} />
        </div>
      </div>
    );
  }

  const { saving, rows } = homeRows(entries);
  // Display only. The empty state still reads `rows`; refill and paging read the stored entries.
  const shelved = new Set(sections.flatMap((section) => section.entries.map((entry) => entry.key)));
  const listed = rows.filter((row) => !shelved.has(row.key));
  const writesOff = offline || isOffline;

  const like = (entry: HomeEntry) => {
    const heart = heartFor(entry);
    if (!heart.known || heart.pending || writesOff) return;
    void dispatch(
      setHomeLike({ ownerId: viewerId, subject: entry.subject, key: entry.key, shown: heart })
    ).then((outcome) => {
      if (outcome === "failed") toast({ title: "Couldn't update that like.", variant: "danger" });
    });
  };

  const renderRow = (entry: HomeEntry) =>
    entry.kind === "digest" ? (
      <HomeDigestRow key={entry.key} entry={entry} heart={heartFor(entry)} offline={writesOff} onLike={() => like(entry)} />
    ) : (
      <HomeBookmarkRow
        key={entry.key}
        entry={entry}
        ownerId={viewerId}
        heart={heartFor(entry)}
        expanded={expanded.has(entry.key)}
        offline={writesOff}
        onToggle={() => dispatch(expansionToggled({ ownerId: viewerId, scope, key: entry.key }))}
        onLike={() => like(entry)}
        onComment={() => setCommentsFor(entry)}
        onSaved={() => undefined}
        menu={
          <FeedbackMenu
            entry={entry}
            onNotInterested={() => notInterested(entry)}
            onFewerFromDomain={() => fewerFromDomain(entry)}
            onMuteTopic={() => muteTopic(entry)}
          />
        }
      />
    );

  const empty = rows.length === 0 && !pageError && !recovering;

  return (
    <div className="px-6 max-[640px]:px-0">
      <div className={EDITION}>
        {/*
          The offline strip. Persistent — it is not a toast, because the
          condition does not pass on its own — and it sits above the edition
          rather than instead of it: what is on screen was fetched and is
          still readable.
        */}
        {isOffline ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-line bg-bg-subtle px-3.5 py-2.5"
          >
            <WifiOff
              aria-hidden="true"
              className="mt-px size-3.5 shrink-0 text-[color:var(--cd-warning)] [stroke-width:1.7]"
            />
            <p className="m-0 font-sans text-[12.5px] leading-[1.5] text-fg-secondary">
              <b className="font-medium text-fg">You&apos;re offline.</b> These
              are the items already loaded. Nothing new arrives, and likes and
              saves wait until you&apos;re back.
            </p>
          </div>
        ) : null}

        <EditionHeader
          scope={scope}
          onScopeChange={(next) => router.push(feedHref(next))}
          readerName={readerName}
          now={readerNow}
          updated={updatedLabel}
        />

        <SavingNowStrip pending={saving} ownerId={viewerId} />

        <PickUp entries={rail.continueReading} />

        {sections.map((section) => (
          <HomeShelf key={section.key} section={section} cards={section.entries} />
        ))}

        <div className={HOME_GRID}>
          <section aria-label="Feed" className={FEED_COLUMN}>
            {recovering && rows.length === 0 ? <div role="status" aria-label="Loading reading picks"><HomeRowSkeleton /></div> : empty ? (
              <EmptyState
                ground
                icon={Inbox}
                title={scope === FeedScope.ForYou && (saving.length > 0 || hasActiveCaptures) ? "Your link is being prepared." : feedEmptyCopy(scope).title}
                description={scope === FeedScope.ForYou && (saving.length > 0 || hasActiveCaptures) ? "Reading picks will appear when available." : feedEmptyCopy(scope).description}
                action={
                  // The scope control is still right above, so "back" is
                  // already one click away. An empty Following is a reader
                  // with nobody to follow — the copy names Explore, and so
                  // does the one button.
                  scope === FeedScope.Following ? (
                    <Button size="sm" asChild>
                      <Link href="/explore">Find people on Explore</Link>
                    </Button>
                  ) : scope === FeedScope.ForYou && !saving.length && !hasActiveCaptures ? <NewUserHero compact offline={writesOff} ownerId={viewerId} /> : scope === FeedScope.ForYou ? null : (
                    <Button
                      size="sm"
                      onClick={() => router.push(feedHref(FeedScope.ForYou))}
                    >
                      Back to For you
                    </Button>
                  )
                }
              />
            ) : (
              <div className="flex flex-col">{listed.map(renderRow)}</div>
            )}

            {/*
              The error panel. Below whatever is already on screen, never in
              place of it, and it carries the one thing worth pressing.
            */}
            {pageError ? (
              <div className="mt-4 rounded-md border border-line bg-bg-subtle p-5">
                <p className="m-0 font-sans text-[13.5px] leading-[1.55] text-fg">
                  {pageError.message}
                </p>
                {/* Only true when there *is* something above. */}
                {entries.length > 0 ? (
                  <p className="m-0 pt-1 font-sans text-[12.5px] leading-[1.5] text-fg-secondary">
                    Nothing is lost — everything above is still here.
                  </p>
                ) : null}
                <div className="pt-3">
                  <Button
                    size="sm"
                    loading={loadingMore || serverRead !== null}
                    onClick={() => {
                      setPageError(undefined);
                      if (pageError.kind === "page" && cursor) void loadMore();
                      else router.refresh();
                    }}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            ) : null}

            {/*
              The sentinel: a skeleton row that is both the trigger and the
              signal. No "Load more" button — Home has no pagination controls.
            */}
            {cursor && !pageError ? (
              <div ref={sentinelRef} aria-hidden="true">
                <HomeRowSkeleton />
              </div>
            ) : null}

            {/*
              The end of the edition. A feed built to be finished says when it
              is, rather than trailing off into a hairline and blank page.
            */}
            {!cursor && !pageError && !empty ? (
              <p className="m-0 pt-6 font-sans text-[12.5px] leading-[1.5] text-fg-tertiary">
                That&apos;s everything for now.
              </p>
            ) : null}
          </section>

          <HomeRail topics={rail.topics} people={rail.people} />
        </div>
      </div>

      {/*
        One drawer for the whole list, not one per row: a dialog rendered
        twenty times is twenty focus traps.
      */}
      <CommentDrawer
        ownerId={viewerId}
        bookmarkId={commentsFor?.bookmarkId ?? ""}
        title={commentsFor?.title}
        commentCount={commentsFor?.commentCount ?? 0}
        open={commentsFor !== null}
        onOpenChange={(open) => !open && setCommentsFor(null)}
        offline={offline || isOffline}
      />
    </div>
  );
}

/**
 * Loading — the edition header with its scope control live, four text-row
 * skeletons, and a rail whose labels are already readable
 * (docs/design-system/pages.md § Home).
 *
 * The scope control is not a skeleton: it is the one control on the page that
 * works before the data does, and greying it out would make the page look
 * further from ready than it is.
 */
export function HomeFallback({
  scope,
  readerName,
}: {
  scope: FeedScope;
  readerName?: string;
}) {
  return (
    <div className="px-6 max-[640px]:px-0">
      <div className={EDITION}>
        <EditionHeader scope={scope} readerName={readerName} />
        <div className={HOME_GRID}>
          <section className={FEED_COLUMN} aria-busy="true">
            <HomeRowSkeleton className="pt-0" />
            <HomeRowSkeleton />
            <HomeRowSkeleton />
            <HomeRowSkeleton />
          </section>
          <HomeRailSkeleton />
        </div>
      </div>
    </div>
  );
}
