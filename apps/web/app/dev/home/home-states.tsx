"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Provider } from "react-redux";
import { FeedItemFromJSON } from "@cosmic-dolphin/api-client";

import { DevShell } from "@/app/dev/dev-shell";
import { HomeFallback, HomeView, type HomeViewProps } from "@/components/feed/home-view";
import { toHomeEntries } from "@/components/feed/home-data";
import type { HomeRailProps } from "@/components/feed/home-rail";
import { AppShell } from "@/components/shell/app-shell";
import { makeStore, type AppStore } from "@/lib/store";
import { captureStarted, saveCapture } from "@/lib/store/slices/bookmarksSlice";
import { accountRendered, nextHomeSequence, saveFinished, sendHomeFeedback } from "@/lib/store/slices/homeSlice";
import comparison from "../../../../mobile/dev/home-fixture.json";
import rowCases from "../../../../mobile/dev/home-row-cases.json";
import { recentShelf, shelves, streamEntries, topicShelf } from "./stream-fixture";

/* ---------------------------------------------------------------------------
   Fixtures.

   API payloads through the real adapter and the real `HomeView`, so what this
   page shows is what `/my/dashboard` shows. State names match the prototype's
   scenarios. `offline` keeps every state but the page error off the network.
   --------------------------------------------------------------------------- */

const VIEWER = "fixture-reader";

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

const LIBRARY = ["earthrise", "m0", "m1", "m2", "m3", "m4", "blocks", "m5", "m6", "m7", "m8", "m9", "m10", "m11", "m12", "m13", "m14"];
const RANKED = ["grid", "bk_8f2a", "digest", "own-multi", "video", "bk_3e77", "reshared", "publisher", "followed-single", "own-public", "legacy", "uncertain", ...LIBRARY];
const NO_PAIR = { plain: ["m0", "own-multi", "bk_8f2a", "reshared", "legacy", "uncertain"] };
const MEMORY = ["blocks", "m5", "m6", "m7", "m8", "m9"];
const ENGINEERING = ["m4", "m10", "m11", "m12", "m13", "m14"];

const STREAM = {
  entries: streamEntries(RANKED),
  sections: shelves(recentShelf(LIBRARY.slice(0, 5)), topicShelf("AI Memory", 8, MEMORY), topicShelf("Software Engineering", 7, ENGINEERING)),
};

const ROW_CASES = toHomeEntries(
  [
    { type: "pending", bookmark: { ...rowCases.rows[0].item.bookmark, id: "pending-row", title: "A practical notebook for checking retrieval quality", processingStatus: "processing", cosmicBriefSummary: "" } },
    ...rowCases.rows.slice(0, 3).map((row) => row.item),
    rowCases.digest.item,
    ...rowCases.rows.slice(3).map((row) => row.item),
  ].map((item) => FeedItemFromJSON(item)),
  new Date(rowCases.now),
);

function capture(store: AppStore, id: string, title: string, status: "saving" | "failed" | "saved") {
  const url = `https://every.to/p/${id}`;
  store.dispatch(captureStarted({ id, ownerId: VIEWER, url, domain: "every.to", title, status: status === "failed" ? "failed" : "saving", error: status === "failed" ? "The server didn't answer." : undefined }));
  if (status !== "saved") return;
  store.dispatch(saveCapture.fulfilled({ captureId: id, ownerId: VIEWER, bookmarkId: id, alreadySaved: false, title, processingStatus: "processing" }, id, { url }));
  store.dispatch(saveFinished({ ownerEpoch: store.getState().home.ownerEpoch, id, sequence: nextHomeSequence() }));
}

interface State {
  label: string;
  props?: Partial<HomeViewProps>;
  setUp?: (store: AppStore) => void;
}

const STATES = {
  populated: { label: "Populated" },
  progress: { label: "Progress", props: { rail: RAIL } },
  saving: {
    label: "Saving",
    setUp: (store) => {
      capture(store, "finished", "How to pick a memory store", "saved");
      capture(store, "the-memory-budget", "The memory budget", "saving");
    },
  },
  "capture-failed": { label: "Capture failed", setUp: (store) => capture(store, "the-memory-budget", "every.to/p/the-memory-budget", "failed") },
  fallback: {
    label: "Fallback",
    props: {
      entries: streamEntries(["grid", "no-text", "bk_3e77", "publisher", "bk_8f2a", "own-multi", "legacy", "uncertain", "reshared", "video", ...LIBRARY], NO_PAIR),
      sections: shelves(recentShelf(LIBRARY.slice(0, 5), NO_PAIR), topicShelf("AI Memory", 8, MEMORY, NO_PAIR), topicShelf("Software Engineering", 7, ENGINEERING)),
    },
  },
  failures: {
    label: "Failures",
    props: {
      entries: streamEntries(["failed", "grid", "private", "no-slug", "bk_8f2a", "own-multi", "video", "reshared"], { brokenImage: ["grid"] }),
      sections: shelves(recentShelf(["failed-recent", "private-recent", "earthrise", "m0", "m1"], { brokenImage: ["earthrise"] }), topicShelf("AI Memory", 8, MEMORY)),
    },
  },
  few: { label: "No topics", props: { entries: streamEntries(["grid", "bk_8f2a", "own-multi", "video"]), sections: shelves(recentShelf(LIBRARY.slice(0, 5))) } },
  muted: {
    label: "Muted",
    setUp: (store) => void store.dispatch(sendHomeFeedback({ ownerId: VIEWER, request: { kind: "mute_topic", topic: "ai memory" }, send: async () => undefined })),
  },
  sections: { label: "Shelves unavailable", props: { sections: [] } },
  "caught-up": { label: "Caught up", props: { entries: [], sections: shelves(recentShelf(LIBRARY.slice(0, 5))) } },
  first: { label: "First save", props: { entries: [], sections: [], rail: EMPTY_RAIL, newUser: true } },
  loading: { label: "Loading" },
  error: { label: "Page error", props: { nextCursor: "unreachable", offline: false } },
  "first-error": { label: "Load error", props: { entries: [], sections: [], error: "We couldn't reach your feed." } },
  offline: { label: "Offline", props: { forceOffline: true } },
  paging: { label: "Paging", props: { nextCursor: "cursor-fixture" } },
  account: { label: "Second account", props: { viewerId: "second-reader", entries: streamEntries(["short-source", "followed-single", "long-title", "no-text"]), sections: shelves(recentShelf(["short-source", "long-title", "no-text"])) } },
  "row-cases": { label: "Row cases", props: { entries: ROW_CASES, sections: [] } },
} satisfies Record<string, State>;

type StateKey = keyof typeof STATES;
const OPTIONS = (Object.keys(STATES) as StateKey[]).map((value) => ({ value, label: STATES[value].label }));

/** Module state, like the app's store, so leaving and coming back finds the held edition. */
const stores = new Map<StateKey, AppStore>();
function storeFor(state: StateKey): AppStore {
  if (typeof window === "undefined") return makeStore();
  let store = stores.get(state);
  if (!store) {
    store = makeStore();
    const definition: State = STATES[state];
    store.dispatch(accountRendered(definition.props?.viewerId ?? VIEWER));
    stores.set(state, store);
  }
  return store;
}

function Gallery({ state }: { state: StateKey }) {
  const [store] = React.useState(() => storeFor(state));
  const definition: State = STATES[state];
  React.useEffect(() => {
    if (store.getState().bookmarks.captures.length === 0 && store.getState().home.feedback.length === 0) definition.setUp?.(store);
  }, [definition, store]);
  return (
    <Provider store={store}>
      {state === "loading" ? (
        <HomeFallback viewerId={VIEWER} />
      ) : (
        <HomeView viewerId={VIEWER} newUser={false} rail={{ ...RAIL, continueReading: [] }} offline {...STREAM} {...definition.props} />
      )}
    </Provider>
  );
}

/**
 * `/dev/home`: Home's state gallery. `?state=` opens one, and `?parity=1`
 * drops the gallery's own strip for screenshots.
 */
export function HomeStates() {
  const params = useSearchParams();
  const requested = params.get("state") as StateKey;
  const [state, setState] = React.useState<StateKey>(requested in STATES ? requested : "populated");
  const gallery = <Gallery key={state} state={state} />;

  if (params.get("parity") === "1") {
    const populated = params.get("nav") === "populated";
    return (
      <AppShell
        currentPath="/my/dashboard"
        collections={populated ? comparison.navigation.collections : []}
        counts={populated ? comparison.navigation.counts : comparison.counts}
        user={{ name: comparison.readerName, email: comparison.navigation.email, href: "/my/profile" }}
      >
        {gallery}
      </AppShell>
    );
  }

  return (
    <DevShell title="Home states" currentPath="/my/dashboard" states={OPTIONS} state={state} onStateChange={setState}>
      {gallery}
    </DevShell>
  );
}
