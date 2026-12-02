import React from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import HomeScreen from "../(tabs)/index";
import { FeedItemFromJSON, HomeSectionFromJSON, type Bookmark, type ContinueReadingItem, type FeedItem } from "@cosmic-dolphin/api-client";
import rowCases from "../../dev/home-row-cases.json";
import data from "../../dev/home-fixture.json";

const bookmark = (value: typeof data.items[number]["bookmark"]): Bookmark => ({
  ...value, createdAt: new Date(value.createdAt), updatedAt: new Date(value.updatedAt), processingStatus: "completed",
});
const items = data.items.map(item => ({ ...item, bookmark: bookmark(item.bookmark) })) as FeedItem[];
const resume = data.resume.map(item => ({ ...item, bookmark: bookmark(item.bookmark), progress: { ...item.progress, updatedAt: new Date(item.progress.updatedAt) } })) as ContinueReadingItem[];
/** "Your last saves" as the API sends it: the row cases' own saves, newest first. */
const sections = [HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: rowCases.rows.map(row => row.item)
  .filter(item => item.type === "own_save").sort((a, b) => Date.parse(b.bookmark!.createdAt) - Date.parse(a.bookmark!.createdAt)).slice(0, 15) })];
/** Matched sample content. No session or production-data proof is implied. */
export default function HomeGallery() {
  const { state, nav } = useLocalSearchParams<{ state?: string; nav?: string }>();
  if (!__DEV__) return <Text>Not found</Text>;
  const empty = state === "empty" || state === "new-user";
  const fixture = { collections: nav === "populated" ? data.navigation.collections : [], readerEmail: data.navigation.email, items: empty ? [] : state === "rows" || state === "sections" ? [...rowCases.rows.map(row => row.item), rowCases.digest.item].map(FeedItemFromJSON) : state === "full" ? data.fullItems.map(FeedItemFromJSON) : items, resume: empty ? [] : resume, sections: state === "sections" ? sections : undefined,
    computedAt: new Date(data.computedAt), now: new Date(state === "rows" || state === "sections" ? rowCases.now : data.now), readerName: data.readerName,
    counts: state === "new-user" ? { ...data.counts, all: 0, unread: 0 } : nav === "populated" ? data.navigation.counts : data.counts, loading: state === "loading" };
  return <HomeFeedFixtureContext.Provider value={fixture}><View style={{ flex: 1 }}><HomeScreen key={state ?? "populated"} /></View></HomeFeedFixtureContext.Provider>;
}
