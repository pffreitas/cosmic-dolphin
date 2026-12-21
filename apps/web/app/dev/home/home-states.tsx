"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { Provider } from "react-redux";
import { makeStore } from "@/lib/store";
import comparison from "../../../../mobile/dev/home-fixture.json";
import rowCases from "../../../../mobile/dev/home-row-cases.json";
import { FeedItemFromJSON, FeedScope, HomeSectionFromJSON, type FeedItem } from "@cosmic-dolphin/api-client";

import { DevShell } from "@/app/dev/dev-shell";
import { HomeFallback, HomeView } from "@/components/feed/home-view";
import { toHomeEntries, toHomeSections, type HomeEntry } from "@/components/feed/home-data";
import type { HomeRailProps } from "@/components/feed/home-rail";

/* ---------------------------------------------------------------------------
   Fixtures.

   The API's own payloads, through the real adapter: the matched Home fixture
   and the shared row cases that native renders too
   (apps/mobile/dev/home-row-cases.json). The rows are the real `HomeView`, so
   what this page shows is what `/my/dashboard` shows — including the overflow
   menu, which posts nothing here because `offline` is set on every state.
   --------------------------------------------------------------------------- */

const VIEWER = "fixture-reader";

function entries(items: unknown[], now: string): HomeEntry[] {
  return toHomeEntries(items.map((item) => FeedItemFromJSON(item) as FeedItem), new Date(now));
}

const POPULATED = entries(comparison.items, comparison.now);

const ROW_CASES = entries(
  [
    { type: "pending", bookmark: { ...rowCases.rows[0].item.bookmark, id: "pending-row", title: "A practical notebook for checking retrieval quality", processingStatus: "processing", cosmicBriefSummary: "" } },
    ...rowCases.rows.slice(0, 3).map((row) => row.item),
    rowCases.digest.item,
    ...rowCases.rows.slice(3).map((row) => row.item),
  ],
  rowCases.now
);

/** "Your last saves" as the API sends it: the row cases' own saves, newest first. */
const SECTIONS = toHomeSections(
  [
    HomeSectionFromJSON({
      kind: "recent_saves",
      title: "Your last saves",
      items: rowCases.rows
        .map((row) => row.item)
        .filter((item) => item.type === "own_save")
        .sort((a, b) => Date.parse(b.bookmark!.createdAt) - Date.parse(a.bookmark!.createdAt))
        .slice(0, 15),
    }),
  ],
  new Date(rowCases.now)
);

const RAIL: HomeRailProps = {
  continueReading: comparison.resume.map((item) => ({
    bookmarkId: item.bookmark.id,
    href: `/bookmarks/${item.bookmark.id}`,
    title: item.bookmark.title,
    percent: item.progress.percent,
    timeLeft: `${Math.max(1, Math.ceil(item.bookmark.metadata.readingTime * (1 - item.progress.percent / 100)))} min left`,
  })),
  topics: [
    { topic: "agent memory", count: 6, href: "/search?q=agent%20memory" },
    { topic: "retrieval", count: 4, href: "/search?q=retrieval" },
    { topic: "typography", count: 3, href: "/search?q=typography" },
  ],
  people: [
    { id: "u1", handle: "maya", name: "Maya Okafor", href: "/u/maya", savesThisWeek: 4 },
    { id: "u2", handle: "dshipper", name: "Dan Shipper", href: "/u/dshipper", savesThisWeek: 2 },
  ],
};

const EMPTY_RAIL: HomeRailProps = { continueReading: [], topics: [], people: [] };

const COMPUTED_AT = new Date(Date.now() - 4 * 60 * 1000);

type StateKey = "populated" | "row-cases" | "sections" | "paging" | "loading" | "new-user" | "empty-scope" | "error" | "offline";

const STATES: { value: StateKey; label: string }[] = [
  { value: "populated", label: "Populated" },
  { value: "row-cases", label: "Row cases" },
  { value: "sections", label: "Sections" },
  { value: "paging", label: "Paging" },
  { value: "loading", label: "Loading" },
  { value: "new-user", label: "New user" },
  { value: "empty-scope", label: "Empty scope" },
  { value: "error", label: "Error" },
  { value: "offline", label: "Offline" },
];

/**
 * `/dev/home` — Home's state gallery.
 *
 */
export function HomeStates() {
  const [fixtureStore] = React.useState(makeStore);
  const params = useSearchParams();
  const initial = (STATES.find((option) => option.value === params.get("state"))?.value ?? "populated") as StateKey;
  const [state, setState] = React.useState<StateKey>(initial);

  if (params.get("parity") === "1") {
    const empty = params.get("state") === "empty";
    const newUser = params.get("state") === "new-user";
    const scope = params.get("scope") === "following" ? FeedScope.Following : params.get("scope") === "unread" ? FeedScope.Unread : FeedScope.ForYou;
    const items = params.get("state") === "full" ? entries(comparison.fullItems, comparison.now) : params.get("state") === "row-cases" ? ROW_CASES : POPULATED;
    return (
      <Provider store={fixtureStore}><AppShell
        currentPath="/my/dashboard"
        collections={params.get("nav") === "populated" ? comparison.navigation.collections : []}
        counts={params.get("nav") === "populated" ? comparison.navigation.counts : comparison.counts}
        user={{ name: comparison.readerName, email: comparison.navigation.email, href: "/my/profile" }}
      >
        <HomeView
          scope={scope}
          viewerId={VIEWER}
          entries={empty || newUser ? [] : items}
          rail={empty || newUser ? EMPTY_RAIL : { ...EMPTY_RAIL, continueReading: RAIL.continueReading }}
          readerName={comparison.readerName}
          computedAt={new Date(comparison.computedAt)}
          newUser={newUser}
          offline
        />
      </AppShell></Provider>
    );
  }

  return (
    <Provider store={fixtureStore}><DevShell title="Home states" currentPath="/my/dashboard" states={STATES} state={state} onStateChange={setState}>
      {state === "loading" ? (
        <HomeFallback scope={FeedScope.ForYou} readerName="Paulo Freitas" />
      ) : (
        <HomeView
          key={state}
          offline
          viewerId={VIEWER}
          forceOffline={state === "offline"}
          scope={state === "empty-scope" ? FeedScope.Following : FeedScope.ForYou}
          entries={state === "new-user" || state === "empty-scope" ? [] : state === "row-cases" || state === "sections" ? ROW_CASES : POPULATED}
          sections={state === "sections" ? SECTIONS : undefined}
          nextCursor={state === "paging" ? "cursor-fixture" : undefined}
          computedAt={COMPUTED_AT}
          newUser={state === "new-user"}
          error={state === "error" ? "We couldn't reach your feed." : undefined}
          rail={state === "empty-scope" ? EMPTY_RAIL : RAIL}
          readerName="Paulo Freitas"
        />
      )}
    </DevShell></Provider>
  );
}
