"use client";

import * as React from "react";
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
import { FeedScope, type Bookmark, type FeedFeedbackRequest } from "@cosmic-dolphin/api-client";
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
import { focusRing } from "@/components/ui/focus-ring";
import { useToast } from "@/components/ui/toast";
import { useCaptureToast } from "@/components/bookmark/capture-toast";
import { CommentDrawer } from "@/components/social/comment-drawer";
import { isCaptureUrl } from "@/lib/capture";
import { FeedClientAPI } from "@/lib/api/feed-client";
import { useBookmarkProcessingTimeline } from "@/lib/hooks/useBookmarkProcessingTimeline";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import type { RootState } from "@/lib/store";
import { saveCapture } from "@/lib/store/slices/bookmarksSlice";
import {
  accountRendered,
  editionBuilt,
  editionOpened,
  entrySaved,
  expansionToggled,
  nextHomeSequence,
  pageAppended,
  resolveHomeHeart,
  selectLikeRecord,
  sendHomeFeedback,
  setHomeLike,
  type HomeHeart,
} from "@/lib/store/slices/homeSlice";

import { SAVED_STEPS, SavingNow, SavingRow, useFinishedSave } from "./saving-now";
import { PendingCaptureRow } from "@/components/bookmark/pending-captures";
import { toHomeEntries, toHomeSections, type HomeBookmarkEntry, type HomeEntry, type HomeResume, type HomeSectionEntry } from "./home-data";
import { isStory, placeHome, visibleBlocks, withResume, withoutResumed, type HomeBlock } from "./home-placement";
import { useHomeReturn, useIsomorphicLayoutEffect } from "./home-return";
import { HomeBookmarkRow, HomeDigestRow, HomeRowSkeleton } from "./home-row";
import { HomeRail, HomeRailProps, HomeRailSkeleton } from "./home-rail";
import { HomeShelf } from "./home-shelf";

/**
 * Home, `/my/dashboard`: docs/specs/2026-12-20-home-feed.md and
 * docs/design-system/pages.md § Home.
 *
 * One Stream: what is *Saving now*, then *Jump back in* (part-read saves, then
 * your last saves), stories, digests and topic shelves in one column, beside
 * a 260px rail that is **gone entirely below 900px**. Nothing in the rail is
 * unique, so a narrow window costs the reader a shortcut, never a destination.
 *
 * What the Stream shows is the held edition in `homeSlice`. Server props start
 * one and never replace it, so Home holds still until the reader reloads.
 *
 * Two things would break hydration if they rendered on the server pass, and a
 * page whose hydration was abandoned screenshots perfectly with every control
 * dead:
 *
 *  - **The held edition** exists only in the browser. The server pass and
 *    hydration use the props.
 *  - **The offline strip** reads `navigator.onLine`, which the server cannot
 *    know.
 */

const PAGE_SIZE = 20;

export interface HomeViewProps {
  /** The signed-in account this page was rendered for. */
  viewerId: string;
  entries: HomeEntry[];
  nextCursor?: string;
  /** The first load failed. An inline panel, never instead of the page. */
  error?: string;
  /** The reader has no saves at all, which is not the same as nothing ranked. */
  newUser: boolean;
  /** Absent while the server is still reading it. */
  rail?: HomeRailProps;
  /** Your last saves, then the reader's topics in the server's order. */
  sections?: HomeSectionEntry[];
  /** Part-read saves. They lead the first shelf, which then reads "Jump back in". */
  resume?: HomeResume[];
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
const PAGE = "mx-auto flex w-full max-w-[1100px] flex-col gap-7 pb-10";

const HOME_GRID = cn(
  "grid grid-cols-1 gap-10",
  "min-[900px]:grid-cols-[minmax(0,720px)_260px] min-[900px]:justify-between",
);

/** Stories and shelves size themselves from this column, not from the window. */
const FEED_COLUMN = "flex min-w-0 flex-col [container-type:inline-size]";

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

/** A pending item from the feed, followed to its end like a capture. */
function PendingEntryRow({ entry, offline }: { entry: HomeBookmarkEntry; offline: boolean }) {
  const seed = React.useMemo(() => ({ id: entry.bookmarkId, processingStatus: "processing" }) as Bookmark, [entry.bookmarkId]);
  const known = useAppSelector((state) => entry.bookmarkId in state.home.finished);
  const { bookmark, timeline, steps } = useBookmarkProcessingTimeline(entry.bookmarkId, seed, { enabled: !offline && !known });
  const finished = useFinishedSave(entry.bookmarkId, bookmark.processingStatus === "completed");
  return (
    <SavingRow
      href={entry.href ?? `/bookmarks/${entry.bookmarkId}`}
      title={entry.title}
      domain={entry.domain ?? ""}
      faviconUrl={entry.faviconUrl}
      timestamp={entry.savedAt}
      steps={finished ? SAVED_STEPS : timeline ? steps : entry.steps}
    />
  );
}

/**
 * Every save in flight: the reader's optimistic captures (the omnibox's
 * pastes, newest first) and the feed's own `pending` items.
 *
 * A capture the server has accepted can also be a pending item in the feed,
 * the same save twice. The capture wins: it is the row the reader watched
 * appear, and it carries the Retry and Dismiss the feed row does not.
 */
function useSaving(viewerId: string, held: HomeEntry[]) {
  const allCaptures = useAppSelector((state) => state.bookmarks.captures);
  const finished = useAppSelector((state) => state.home.finished);
  const removals = useAppSelector((state) => state.home.removals);
  const saves = held.filter((entry): entry is HomeBookmarkEntry => entry.kind === "bookmark");
  const joined = new Set(saves.filter((entry) => !entry.processing).map((entry) => entry.bookmarkId));
  const removed = (id: string) => removals[id]?.reach === "everywhere";

  const own = allCaptures.filter((capture) => capture.ownerId === viewerId);
  const captures = own.filter(({ bookmarkId: id }) => !id || !(removed(id) || (id in finished && joined.has(id))));
  const captured = new Set(captures.map((capture) => capture.bookmarkId));
  const pending = saves.filter((entry) => entry.processing && !captured.has(entry.bookmarkId) && !joined.has(entry.bookmarkId) && !removed(entry.bookmarkId));
  const ids = [...captures.map((capture) => capture.bookmarkId), ...pending.map((entry) => entry.bookmarkId)];
  return {
    captures,
    pending: pending.filter((entry, index) => pending.findIndex((other) => other.key === entry.key) === index),
    /** Still being prepared: a save that finished is only waiting for the next edition. */
    active: ids.some((id) => !id || !(id in finished)),
    /** The newest save that finished here and is not in the edition yet. */
    waiting: Math.max(0, ...ids.map((id) => (id && finished[id]) || 0)),
  };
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

function watchConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

function useBrowserOffline(): boolean {
  return React.useSyncExternalStore(watchConnection, () => !navigator.onLine, () => false);
}

const FAILURES = {
  page: "The next page didn't arrive.",
  rebuild: "The feed couldn't be refreshed.",
} as const;

const NO_SECTIONS: HomeSectionEntry[] = [];
const NO_RESUME: HomeResume[] = [];

export function HomeView(props: HomeViewProps) {
  const { viewerId, entries } = props;
  const epoch = useAppSelector((state) => state.home.ownerEpoch);
  const present = useAppSelector((state) => state.home.ownerId === viewerId);
  const [arrived, setArrived] = React.useState<{ entries: HomeEntry[]; epoch: number }>();
  if (present && arrived?.entries !== entries) setArrived({ entries, epoch });
  // Rows from before the account left and came back do not know what was removed since.
  const outdated = present && arrived?.entries === entries && arrived.epoch !== epoch;
  return <HomeStream key={`${viewerId}:${epoch}`} outdated={outdated} {...props} />;
}

function HomeStream({
  viewerId,
  entries: initialEntries,
  nextCursor: initialCursor,
  error,
  newUser,
  rail,
  sections: initialSections = NO_SECTIONS,
  resume = NO_RESUME,
  offline = false,
  forceOffline = false,
  outdated,
}: HomeViewProps & { outdated: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const hydrated = useHydrated();
  const home = useAppSelector((state) => state.home);
  const browserOffline = useBrowserOffline();
  const isOffline = forceOffline || browserOffline;
  const writesOff = offline || isOffline;

  const waitingForServer = rail === undefined;
  useIsomorphicLayoutEffect(() => {
    dispatch(accountRendered(viewerId));
    if (error || waitingForServer || outdated) return;
    dispatch(editionOpened({ ownerId: viewerId, id: nextHomeSequence(), pages: [initialEntries], sections: initialSections, cursor: initialCursor }));
  }, [dispatch, outdated, viewerId, error, waitingForServer, initialEntries, initialSections, initialCursor]);

  const held = hydrated && home.ownerId === viewerId ? home.edition : null;
  const pages = React.useMemo(() => held?.pages ?? (outdated ? [] : [initialEntries]), [held?.pages, outdated, initialEntries]);
  const sections = held?.sections ?? (outdated ? NO_SECTIONS : initialSections);
  const cursor = held ? held.cursor : error || outdated ? undefined : initialCursor;
  const placed = React.useMemo(() => withResume(placeHome({ pages, sections }), resume), [pages, sections, resume]);
  const blocks = React.useMemo(
    () => withoutResumed(hydrated ? visibleBlocks(placed, home.removals, home.feedback.map((entry) => entry.request)) : placed),
    [hydrated, placed, home.removals, home.feedback],
  );
  const { root, onClickCapture, willRemove } = useHomeReturn({ placed, visible: blocks, carryOpened: waitingForServer });

  const heldEntries = React.useMemo(() => [...pages.flat(), ...sections.flatMap((section) => section.entries)], [pages, sections]);
  const saving = useSaving(viewerId, heldEntries);

  const [commentsFor, setCommentsFor] = React.useState<HomeBookmarkEntry | null>(null);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [failure, setFailure] = React.useState<keyof typeof FAILURES>();
  const [retrying, startRetry] = React.useTransition();

  const loadMore = React.useCallback(async () => {
    const { ownerId, ownerEpoch, edition } = store.getState().home;
    if (ownerId !== viewerId || !edition?.cursor || loadingMore || writesOff) return;
    setLoadingMore(true);
    setFailure(undefined);
    const read = nextHomeSequence();
    try {
      const page = await FeedClientAPI.page({ scope: FeedScope.ForYou, cursor: edition.cursor, limit: PAGE_SIZE }, viewerId);
      dispatch(pageAppended({
        ownerEpoch,
        editionId: edition.id,
        after: edition.cursor,
        entries: toHomeEntries(page.items ?? [], new Date(), read),
        cursor: page.nextCursor,
      }));
    } catch {
      if (store.getState().home.edition?.id === edition.id) setFailure("page");
    } finally {
      setLoadingMore(false);
    }
  }, [dispatch, loadingMore, store, viewerId, writesOff]);

  const rebuild = React.useCallback(async () => {
    const { ownerId, ownerEpoch } = store.getState().home;
    if (ownerId !== viewerId) return;
    setFailure(undefined);
    const read = nextHomeSequence();
    try {
      const [page, shelves] = await Promise.all([
        FeedClientAPI.page({ scope: FeedScope.ForYou, limit: PAGE_SIZE }, viewerId),
        FeedClientAPI.sections(viewerId).catch(() => []),
      ]);
      const now = new Date();
      dispatch(editionBuilt({
        ownerEpoch,
        read,
        pages: [toHomeEntries(page.items ?? [], now, read)],
        sections: toHomeSections(shelves, now, read),
        cursor: page.nextCursor,
      }));
    } catch {
      setFailure("rebuild");
    }
  }, [dispatch, store, viewerId]);

  const reopened = React.useRef(false);
  React.useEffect(() => {
    if (!outdated || reopened.current) return;
    reopened.current = true;
    void rebuild();
  }, [outdated, rebuild]);

  // Home refills itself only when its last story is gone, and once for each
  // thing that happened since the edition was read.
  const hasStory = blocks.some(isStory);
  const settling = home.feedback.some((entry) => entry.sequence === undefined);
  const happened = Math.max(
    saving.waiting,
    ...Object.values(home.removals).map((removal) => removal.sequence),
    ...home.feedback.map((entry) => entry.sequence ?? 0),
  );
  const refilling = held !== null && !hasStory && !writesOff && happened > held.id;
  const refilled = React.useRef(0);
  React.useEffect(() => {
    if (!refilling || settling || refilled.current >= happened) return;
    refilled.current = happened;
    void rebuild();
  }, [refilling, settling, happened, rebuild]);
  const recovering = !hasStory && !writesOff && (settling || (refilling && failure !== "rebuild"));

  /**
   * Infinite scroll. The skeleton itself is the sentinel, so the thing that
   * triggers the next page is the thing that says a page is coming. A page
   * that adds no visible row changes the cursor, which observes again.
   */
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !cursor || recovering) return;
    const observer = new IntersectionObserver(
      (records) => {
        if (records.some((record) => record.isIntersecting)) void loadMore();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore, recovering]);

  const giveFeedback = (entry: HomeBookmarkEntry, request: FeedFeedbackRequest, title: string) => {
    willRemove(entry.key);
    const send = offline ? async () => undefined : undefined;
    void dispatch(sendHomeFeedback({ ownerId: viewerId, request, send })).then((outcome) => {
      if (outcome === "done") toast({ title });
      if (outcome === "failed") toast({ title: "That didn't reach the ranker", description: "Nothing was changed. Try again.", variant: "danger" });
    });
  };

  if (hydrated && home.ownerId !== viewerId) return <HomeSkeleton />;
  if (outdated && !held && !failure) return <HomeSkeleton />;

  const rows = blocks.filter((block) => block.type === "row");
  const shelved = new Set(blocks.flatMap((block) => (block.type === "shelf" ? block.cards.map((card) => card.identity) : [])));
  const rankedOnShelf = pages.flat().some((entry) => shelved.has(entry.identity));
  const problem = failure ? FAILURES[failure] : held ? undefined : error;
  const empty = rows.length === 0 && !rankedOnShelf && !cursor && !problem && !recovering && !waitingForServer;

  if (newUser && empty && blocks.length === 0 && saving.captures.length === 0) {
    return (
      <div className="px-6 py-6 max-[640px]:px-0">
        <div className="mx-auto w-full max-w-[1100px]">
          <NewUserHero offline={writesOff} ownerId={viewerId} />
        </div>
      </div>
    );
  }

  const heartFor = (entry: HomeEntry): HomeHeart =>
    resolveHomeHeart(entry.like, entry.readSeq, hydrated ? selectLikeRecord({ home }, viewerId, entry.key) : undefined);

  const like = (entry: HomeEntry) => {
    const heart = heartFor(entry);
    if (!heart.known || heart.pending || writesOff) return;
    void dispatch(
      setHomeLike({ ownerId: viewerId, subject: entry.subject, key: entry.key, shown: heart })
    ).then((outcome) => {
      if (outcome === "failed") toast({ title: "Couldn't update that like.", variant: "danger" });
    });
  };

  const renderBlock = (block: HomeBlock) => {
    if (block.type === "shelf") return <HomeShelf key={block.key} section={block.section} cards={block.cards} progress={block.progress} />;
    const { entry } = block;
    if (entry.kind === "digest") {
      return <HomeDigestRow key={entry.key} entry={entry} heart={heartFor(entry)} offline={writesOff} onLike={() => like(entry)} />;
    }
    return (
      <HomeBookmarkRow
        key={entry.key}
        entry={entry}
        ownerId={viewerId}
        heart={heartFor(entry)}
        expanded={held?.expanded.includes(entry.key) ?? false}
        offline={writesOff}
        onToggle={() => dispatch(expansionToggled({ ownerId: viewerId, key: entry.key }))}
        onLike={() => like(entry)}
        onComment={() => setCommentsFor(entry)}
        onSaved={() => dispatch(entrySaved({ ownerEpoch: home.ownerEpoch, key: entry.key }))}
        menu={
          <FeedbackMenu
            entry={entry}
            onNotInterested={() => giveFeedback(entry, { kind: "not_interested", bookmarkId: entry.bookmarkId }, "You won't see that again")}
            onFewerFromDomain={() => giveFeedback(entry, { kind: "fewer_domain", domain: entry.domain }, `Fewer from ${entry.domain}`)}
            onMuteTopic={() => giveFeedback(entry, { kind: "mute_topic", topic: entry.muteTopic }, `Muted “${entry.muteTopic}”`)}
          />
        }
      />
    );
  };

  return (
    <div ref={root} onClickCapture={onClickCapture} className="px-6 max-[640px]:px-0">
      <h1 className="sr-only">Home</h1>
      <div className={PAGE}>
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

        <SavingNow>
          {saving.captures.map((capture) => (
            <PendingCaptureRow key={capture.id} capture={capture} compact offline={offline} />
          ))}
          {saving.pending.map((entry) => (
            <PendingEntryRow key={entry.key} entry={entry} offline={offline} />
          ))}
        </SavingNow>

        <div className={HOME_GRID}>
          <section aria-label="Feed" className={FEED_COLUMN}>
            {blocks.map(renderBlock)}

            {recovering && rows.length === 0 ? (
              <div role="status" aria-label="Loading reading picks"><HomeRowSkeleton /></div>
            ) : null}

            {empty ? (
              <div className="pt-6 first:pt-0">
                {saving.active ? (
                  <EmptyState ground icon={Inbox} title="Your link is being prepared." description="Reading picks will appear when available." />
                ) : (
                  <EmptyState
                    ground
                    icon={Inbox}
                    title="You're caught up for now."
                    description="No more reading picks right now. Save a link to bring something new into your library."
                    action={<NewUserHero compact offline={writesOff} ownerId={viewerId} />}
                  />
                )}
              </div>
            ) : null}

            {problem ? (
              <div className="mt-4 rounded-md border border-line bg-bg-subtle p-5 first:mt-0">
                <p className="m-0 font-sans text-[13.5px] leading-[1.55] text-fg">{problem}</p>
                {blocks.length > 0 ? (
                  <p className="m-0 pt-1 font-sans text-[12.5px] leading-[1.5] text-fg-secondary">
                    Nothing is lost — everything above is still here.
                  </p>
                ) : null}
                <div className="pt-3">
                  <Button
                    size="sm"
                    loading={loadingMore || retrying}
                    onClick={() => {
                      if (failure === "page") void loadMore();
                      else if (failure === "rebuild") void rebuild();
                      else startRetry(() => router.refresh());
                    }}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            ) : null}

            {cursor && !problem && !recovering ? (
              <div ref={sentinelRef} aria-hidden="true">
                <HomeRowSkeleton />
              </div>
            ) : null}

            {!cursor && !problem && !empty && !recovering ? (
              <p className="m-0 pt-6 font-sans text-[12.5px] leading-[1.5] text-fg-tertiary">
                That&apos;s everything for now.
              </p>
            ) : null}
          </section>

          {rail ? <HomeRail topics={rail.topics} people={rail.people} /> : <HomeRailSkeleton />}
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
        offline={writesOff}
      />
    </div>
  );
}

/** Story skeletons and no shelves, beside a rail whose labels are already readable. */
function HomeSkeleton() {
  return (
    <div className="px-6 max-[640px]:px-0">
      <div className={PAGE}>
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

const NO_ENTRIES: HomeEntry[] = [];

/** While the server answers: the held edition when there is one, else skeletons. */
export function HomeFallback({ viewerId }: { viewerId: string }) {
  const hydrated = useHydrated();
  const holds = useAppSelector(({ home }) => home.ownerId === viewerId && home.edition !== null);
  return hydrated && holds ? <HomeView viewerId={viewerId} entries={NO_ENTRIES} newUser={false} /> : <HomeSkeleton />;
}
