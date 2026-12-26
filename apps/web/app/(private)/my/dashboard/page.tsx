import type { Metadata } from "next";
import { Suspense } from "react";
import { FeedScope } from "@cosmic-dolphin/api-client";

import { BookmarksAPI } from "@/lib/api/bookmarks";
import { FeedAPI } from "@/lib/api/feed";
import { HomeFallback, HomeView } from "@/components/feed/home-view";
import { toHomeEntries, toHomeResume, toHomeSections } from "@/components/feed/home-data";
import type { HomeRailProps } from "@/components/feed/home-rail";
import { createClient } from "@/utils/supabase/server";

/**
 * Home, `/my/dashboard`: docs/specs/2026-12-20-home-feed.md and
 * docs/functional-spec/05-feed.md.
 *
 * Always the unfiltered Stream. A `?scope=` from an old link is ignored.
 *
 * Everything time-shaped is formatted **here**, on the server, in one clock.
 * A difference between the server's clock and the reader's would be a text
 * mismatch during hydration, and that does not look like an error: React
 * silently stops attaching handlers and every control on the page dies while
 * the page still screenshots perfectly.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const viewerId = user?.id ?? "";

  return (
    <div className="mx-auto w-full max-w-screen-xl">
      <Suspense fallback={<HomeFallback viewerId={viewerId} />}>
        <HomeData viewerId={viewerId} />
      </Suspense>
    </div>
  );
}

async function HomeData({ viewerId }: { viewerId: string }) {
  // Independent reads, one round trip's worth of waiting. The rail cannot
  // render without its own data and the column cannot render without the feed,
  // so serialising them would only make the page slower.
  const [feed, counts, rail, continueReading, sections] = await Promise.all([
    BookmarksAPI.feed({ scope: FeedScope.ForYou }).then(page => ({ ...page, error: undefined as string | undefined }), () => ({ items: [], nextCursor: undefined, error: "We couldn't reach your feed." })),
    // Tells a person who has not started from one with nothing ranked.
    BookmarksAPI.counts(),
    FeedAPI.rail(),
    FeedAPI.continueReading(3),
    FeedAPI.sections(),
  ]);

  const now = new Date();

  const railProps: HomeRailProps = {
    topics: rail.topics.map((topic) => ({
      topic: topic.topic,
      count: topic.count,
      // Search, not the Library. The Library filters by collection and read
      // status — it has no tag filter to link into, and inventing a query
      // parameter it does not honour would be a link that lies. Search is
      // where a tag is a query today, and D17 is where that surface is rebuilt.
      href: `/search?q=${encodeURIComponent(topic.topic)}`,
    })),
    people: rail.people.map((row) => ({
      id: row.person.id,
      handle: row.person.handle,
      name: row.person.name?.trim() || `@${row.person.handle}`,
      avatarUrl: row.person.pictureUrl,
      href: `/u/${row.person.handle}`,
      savesThisWeek: row.savesThisWeek,
    })),
  };

  const entries = toHomeEntries(feed.items ?? [], now);
  const noCounts = counts === null;

  return (
    <HomeView
      viewerId={viewerId}
      entries={entries}
      nextCursor={feed.nextCursor}
      newUser={counts !== null && counts.all === 0 && counts.archived === 0 && !feed.error}
      error={
        feed.error ?? (noCounts && entries.length === 0
          ? "We couldn't reach your feed."
          : undefined)
      }
      rail={railProps}
      sections={toHomeSections(sections, now)}
      resume={toHomeResume(continueReading, now)}
    />
  );
}
