import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Check, Ellipsis, Plus } from "lucide-react-native";
import { Bookmark } from "@/lib/api";
import { MobileAPI } from "@/lib/mobile-api";
import { useCaptures } from "@/contexts/CaptureContext";
import { useAuth } from "@/contexts/AuthContext";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { Copy } from "./ui/Copy";
import { IconButton } from "./ui/IconButton";
import { Notice } from "./ui/Notice";
import { TARGET, useTheme } from "./ui/theme";

export function domain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Someone else's link, with one button that keeps it. */
export function Recommendation({ bookmark }: { bookmark: Bookmark }) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const { user } = useAuth();
  const { invalidate } = useCaptures();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const kept = saved || bookmark.userId === user?.id;
  const site = domain(bookmark.sourceUrl);
  const summary = bookmark.cosmicBriefSummary || bookmark.metadata?.openGraph?.description;
  const save = async () => {
    if (kept || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await MobileAPI.saveRecommendation(bookmark.id);
      setSaved(true);
      invalidate();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return <View style={{ gap: space.s3, paddingVertical: space.s4, borderBottomWidth: 1, borderColor: colors.border }}>
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.s2 }}>
      <Pressable {...focusEvents} accessibilityRole="button" accessibilityLabel={`Read ${bookmark.title || site}`} onPress={() => router.push(`/bookmark/${bookmark.id}`)}
        style={({ pressed }) => [{ flex: 1, gap: 6, minHeight: TARGET, borderRadius: radius.sm, opacity: pressed ? 0.7 : 1 }, focusStyle]}>
        <Copy role="meta" tone="tertiary">{site}{bookmark.metadata?.readingTime ? ` · ${bookmark.metadata.readingTime} min` : ""}{kept ? " · In your library" : ""}</Copy>
        <Copy role="title2">{bookmark.title || site}</Copy>
        {summary ? <Copy tone="secondary" lines={3}>{summary}</Copy> : null}
        {bookmark.processingStatus === "processing" ? <Copy role="meta" tone="secondary">Cosmic is reading it…</Copy> : null}
      </Pressable>
      <IconButton icon={kept ? Check : busy ? Ellipsis : Plus} label={kept ? "Saved to Library" : `Save ${bookmark.title || "link"} to Library`} disabled={kept || busy} onPress={() => void save()} />
    </View>
    {failed ? <Notice tone="error">The link was not saved. Check your connection and try again.</Notice> : null}
  </View>;
}
