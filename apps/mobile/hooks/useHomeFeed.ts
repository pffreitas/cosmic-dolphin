import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Bookmark, BookmarkLibraryCounts, ContinueReadingItem, FeedItem } from "@cosmic-dolphin/api-client";
import { homeKey } from "@/components/web-home/data";
import { isSaving, type HeldRows } from "@/components/web-home/placement";
import { useAuth } from "@/contexts/AuthContext";
import { readHomeFeedCache, writeHomeFeedCache } from "@/lib/home-feed-cache";
import { homeRemovals } from "@/lib/home-removals";
import { MobileAPI } from "@/lib/mobile-api";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { HomeFeedFixtureContext } from "./HomeFeedFixtureContext";

/** What Home shows until the reader asks for a new one. */
export interface HomeEdition extends HeldRows { cursor?: string }
interface Failure { message: string; page?: boolean }
interface RebuildOptions {
  /** Keeps the rows the server no longer returns, so Undo can restore them. */
  retainItems?: boolean;
  accepts?: () => boolean;
}
const NO_ROWS: HomeEdition = { pages: [], sections: [], retained: new Set() };
const settled = <T,>(result: PromiseSettledResult<T>) => result.status === "fulfilled" ? result.value : undefined;
const unreachable = (result: PromiseSettledResult<unknown>) => result.status === "rejected" && !result.reason?.response?.status;

/** Mount once per owner: a rebuild replaces the edition whole, and nothing else moves its rows. */
export function useHomeFeed() {
  const fixtureValue = useContext(HomeFeedFixtureContext);
  const fixture = __DEV__ ? fixtureValue : undefined;
  const userId = useAuth().user?.id;
  const generation = useRef(0);
  const summary = useRef(0);
  const paging = useRef<symbol>();
  const started = useRef(false);
  const held = useRef<HomeEdition>();
  const known = useRef<{ resume: ContinueReadingItem[]; counts?: BookmarkLibraryCounts }>({ resume: [] });
  const [edition, setEdition] = useState<HomeEdition>();
  const [{ resume, counts }, setKnown] = useState(known.current);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const [serverRead, setServerRead] = useState<{ sequence: number; bookmarks: Bookmark[] }>();
  /** When the read behind each item was issued; cached reads are absent. */
  const [readSeq, setReadSeq] = useState<Record<string, number>>({});
  const hold = (next: HomeEdition) => { held.current = next; setEdition(next); };
  const know = (next: Partial<typeof known.current>) => { known.current = { ...known.current, ...next }; setKnown(known.current); };

  const refresh = useCallback(async (options?: RebuildOptions) => {
    if (fixture || !userId) return;
    const token = ++generation.current;
    const summaryToken = ++summary.current;
    paging.current = undefined;
    setMore(false);
    setRefreshing(true);
    const sequence = nextReadingSequence();
    const [feed, shelves, reading, totals] = await Promise.allSettled([
      MobileAPI.feed("for_you"), MobileAPI.sections(userId), MobileAPI.resume(), MobileAPI.counts(),
    ]);
    if (token !== generation.current) return;
    if (options?.accepts && !options.accepts()) { setRefreshing(false); return; }
    const cached = feed.status === "rejected" && !held.current ? await readHomeFeedCache(userId) : undefined;
    if (token !== generation.current) return;
    if (summaryToken === summary.current) know({
      resume: settled(reading)?.items ?? cached?.resume ?? known.current.resume,
      counts: settled(totals) ?? cached?.counts ?? known.current.counts,
    });
    const sections = settled(shelves) ?? [];
    if (feed.status === "fulfilled") {
      const { items, nextCursor: cursor } = feed.value;
      const returned = new Set(items.map(homeKey));
      const kept = options?.retainItems ? (held.current?.pages.flat() ?? []).filter(item => !isSaving(item) && !returned.has(homeKey(item))) : [];
      homeRemovals.rebuilt(userId, sequence, new Set(kept.flatMap(item => item.bookmark ? [item.bookmark.id] : [])));
      hold({ pages: [[...kept, ...items]], sections, retained: new Set(kept.map(item => homeKey(item)!)), cursor });
      setReadSeq(stamp(items, sequence));
      setServerRead({ sequence, bookmarks: items.flatMap(item => item.bookmark ? [item.bookmark] : []) });
      setFailure(undefined);
      setOffline(false);
      const removals = homeRemovals.of(userId);
      const reachOf = (item: FeedItem) => item.bookmark && removals.get(item.bookmark.id)?.reach;
      void writeHomeFeedCache({ userId, cursor, ...known.current, items: items.filter(item => !reachOf(item)),
        sections: sections.map(section => ({ ...section, items: section.items.filter(item => reachOf(item) !== "everywhere") })) });
    } else {
      setOffline(unreachable(feed) && !!(held.current || cached));
      if (!held.current) hold(cached ? { ...NO_ROWS, pages: [cached.items], sections: cached.sections, cursor: cached.cursor } : { ...NO_ROWS, sections });
      setFailure({ message: "Some reading suggestions could not be loaded. Pull to refresh or try again." });
    }
    setRefreshing(false);
  }, [userId, fixture]);

  const readSummary = useCallback(async () => {
    if (fixture || !userId) return;
    const token = ++summary.current;
    const [reading, totals] = await Promise.allSettled([MobileAPI.resume(), MobileAPI.counts()]);
    if (token !== summary.current) return;
    know({ resume: settled(reading)?.items ?? known.current.resume, counts: settled(totals) ?? known.current.counts });
    if (reading.status === "fulfilled" || totals.status === "fulfilled") setOffline(false);
    else if (unreachable(totals)) setOffline(!!held.current);
  }, [userId, fixture]);

  useFocusEffect(useCallback(() => {
    if (started.current) { void readSummary(); return; }
    started.current = true;
    homeRemovals.clear(fixture ? undefined : userId);
    void refresh();
  }, [refresh, readSummary, userId, fixture]));
  useEffect(() => () => { generation.current++; summary.current++; }, []);

  const loadMore = async () => {
    const cursor = held.current?.cursor;
    if (fixture || paging.current || !cursor) return;
    const job = paging.current = Symbol();
    const token = generation.current;
    const sequence = nextReadingSequence();
    setMore(true); setFailure(undefined);
    try {
      const page = await MobileAPI.feed("for_you", cursor);
      if (token !== generation.current) return;
      const { pages, ...rest } = held.current!;
      hold({ ...rest, pages: [...pages, page.items], cursor: page.nextCursor });
      setReadSeq(previous => ({ ...previous, ...stamp(page.items, sequence) }));
    } catch {
      if (token === generation.current) setFailure({ message: "The next reading lists could not be loaded. Try again.", page: true });
    } finally {
      if (paging.current === job) { paging.current = undefined; setMore(false); }
    }
  };
  const live = {
    edition: edition ?? NO_ROWS, loading: !!userId && !edition, refreshing, more, hasMore: !!edition?.cursor,
    offline, error: failure?.message, retry: failure?.page ? loadMore : () => refresh(),
    resume, counts, serverRead, readSeq, refresh, loadMore,
  };
  return fixture ? { ...live, ...fixture, loading: fixture.loading ?? false, hasMore: fixture.hasMore ?? false, offline: fixture.offline ?? false } : live;
}
function stamp(items: FeedItem[], sequence: number): Record<string, number> {
  return Object.fromEntries(items.flatMap(item => { const key = homeKey(item); return key ? [[key, sequence]] : []; }));
}
