import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListRow } from "@/components/ui/ListRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { GUTTER, NAV_CLEARANCE } from "@/components/ui/theme";
import { Recommendation } from "@/components/Recommendation";
import { useAuth } from "@/contexts/AuthContext";
import { space } from "@/constants/theme";
import { MobileAPI } from "@/lib/mobile-api";
import { buildEditions, type Edition } from "@/lib/home-editions";
import { recalledEdition } from "@/lib/edition-store";
export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const userId = user?.id;
  const router = useRouter();
  const [edition, setEdition] = useState<Edition>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setEdition(undefined);
    setFailed(false);
    const remembered = userId && recalledEdition(userId, id);
    if (remembered) {
      setEdition(remembered);
      setLoading(false);
      return;
    }
    (async () => {
      if (id?.startsWith("digest:")) {
        const digest = await MobileAPI.digest(id.slice(7));
        return {
          id,
          title: digest.title,
          topic: "Across your saves",
          description: digest.summary,
          bookmarks: [],
          digest,
        };
      }
      const [feed, explore] = await Promise.all([
        MobileAPI.feed("for_you"),
        MobileAPI.explore(),
      ]);
      return buildEditions([...feed.items, ...explore.items]).find(
        (value) => value.id === id,
      );
    })()
      .then((value) => {
        if (active) setEdition(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, userId, attempt]);
  return (
    <AppShell contained>
      <ScrollView contentContainerStyle={{ gap: space.s4, padding: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}>
        {loading ? (
          <Skeleton />
        ) : !edition ? (
          <EmptyState
            title={failed ? "This reading list could not be loaded" : "This reading list has changed"}
            description={failed ? "Check your connection and try again." : "Return to Home for your latest topics."}
            action={failed ? "Try again" : "Go to Home"}
            onAction={() => failed ? setAttempt((v) => v + 1) : router.replace("/(tabs)")}
          />
        ) : (
          <>
            <PageHeader title={edition.title} description={edition.description} />
            {edition.digest ? (
              <>
                {edition.digest.keyPoints.length ? <Copy role="section">The connection</Copy> : null}
                {edition.digest.keyPoints.map((point, i) => <Copy key={i} role="body">{point.term ? `${point.term} ` : ""}{point.text}</Copy>)}
                {edition.digest.sources.length ? <View>
                  <Copy role="section">Sources</Copy>
                  {edition.digest.sources.map((source) => <ListRow key={source.bookmarkId} title={source.title} detail={source.domain} chevron onPress={() => router.push(`/bookmark/${source.bookmarkId}`)} />)}
                </View> : null}
              </>
            ) : (
              <View>{edition.bookmarks.map((bookmark) => <Recommendation key={bookmark.id} bookmark={bookmark} />)}</View>
            )}
          </>
        )}
      </ScrollView>
    </AppShell>
  );
}
