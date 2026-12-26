import React, { useContext } from "react";
import { ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { Button, layout, PageHeading } from "@/components/ui/Signal";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { CaptureContext } from "@/contexts/CaptureContext";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { homeRemovals } from "@/lib/home-removals";
import HomeScreen from "../(tabs)/index";
import data from "../../dev/home-fixture.json";
import { homeStates, NOW, OWNER, storyTitle, type HomeState } from "../../dev/home-states";

/**
 * Matched sample content. No session or production-data proof is implied.
 * `/dev/home?state=<name>` opens a state of dev/home-states.ts, `library` the Library header,
 * and a story opens `reader`, whose buttons write what the real reader would.
 */
export default function HomeGallery() {
  const { state = "populated", id = "" } = useLocalSearchParams<{ state?: string; id?: string }>();
  if (!__DEV__) return <Text>Not found</Text>;
  if (state === "reader") return <ReaderStandIn id={id} />;
  if (state === "library") return <AppShell place="library" contained>
    <View style={layout.content}><PageHeading title="All saves" subtitle="Your private archive." /></View>
    <FloatingNavigation homeActive={false} counts={data.counts} />
  </AppShell>;
  return <Gallery key={state} state={homeStates[state] ?? homeStates.populated} />;
}

function Gallery({ state: { edition, resume = [], captures = [], firstSave, ...state } }: { state: HomeState }) {
  const capture = useContext(CaptureContext);
  return <CaptureContext.Provider value={{ ...capture, captures, acknowledge: () => {} }}>
    <HomeFeedFixtureContext.Provider value={{
      ...state, edition, resume, owner: OWNER, now: NOW, readerName: data.readerName, readerEmail: data.navigation.email, collections: data.navigation.collections,
      counts: firstSave ? { ...data.counts, all: 0, unread: 0, archived: 0 } : data.navigation.counts,
      reader: item => ({ pathname: "/dev/home", params: { state: "reader", id: item.bookmark!.id } }),
    }}>
      <View style={{ flex: 1 }}><HomeScreen /></View>
    </HomeFeedFixtureContext.Provider>
  </CaptureContext.Provider>;
}

function ReaderStandIn({ id }: { id: string }) {
  const router = useRouter();
  const leave = (reach?: "everywhere" | "story") => () => { homeRemovals.record(OWNER, id, reach); router.back(); };
  return <AppShell>
    <ScrollView contentContainerStyle={layout.content}>
      <PageHeading title={storyTitle(id)} subtitle="Stands in for the reader. Each button returns to Home." />
      <Button title="Not for me" onPress={leave("everywhere")} />
      <Button title="Mark done" onPress={leave("story")} />
      <Button title="Restore" onPress={leave()} />
    </ScrollView>
    <FloatingNavigation homeActive={false} counts={data.counts} />
  </AppShell>;
}
