import React, { useRef } from "react";
import { Platform, Pressable, View } from "react-native";
import { Ellipsis } from "lucide-react-native";
import { Bookmark } from "@/lib/api";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { domain } from "./Recommendation";
import { Copy } from "./ui/Copy";
import { IconButton } from "./ui/IconButton";
import { TARGET, useTheme } from "./ui/theme";

/** One save in a list. The list sets the page margin. */
export function BookmarkCard({ bookmark, onPress, showReadStatus = false, onActions }: {
  bookmark: Bookmark; onPress?: (bookmark: Bookmark) => void; showReadStatus?: boolean;
  /** Receives the button too, so its menu can open from it. */
  onActions?: (bookmark: Bookmark, anchor: React.RefObject<View | null>) => void;
}) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const actions = useRef<View>(null);
  const read = bookmark.isRead ?? Boolean(bookmark.readAt);
  const site = domain(bookmark.sourceUrl);
  const summary = bookmark.cosmicBriefSummary || bookmark.metadata?.openGraph?.description;
  const place = bookmark.collectionPath?.map(part => part.name).join(" / ") || "Inbox";
  const progress = bookmark.processingStatus === "processing" ? " · Cosmic is reading it…" : bookmark.processingStatus === "failed" ? " · Processing needs a retry" : "";
  // VoiceOver goes by where things start, so the card starts as high as the dots beside it and is read before them.
  const first = onActions && Platform.OS === "ios" ? { marginTop: -8, paddingTop: 8 } : undefined;
  return <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.s2, paddingVertical: space.s4, borderBottomWidth: 1, borderColor: colors.border }}>
    <Pressable {...focusEvents} accessibilityRole="button" onPress={() => onPress?.(bookmark)}
      style={({ pressed }) => [{ flex: 1, flexDirection: "row", gap: space.s2, minHeight: TARGET, borderRadius: radius.sm, opacity: pressed ? 0.7 : 1 }, first, focusStyle]}>
      {showReadStatus ? <View accessibilityLabel={read ? "Read" : "Unread"} style={{ width: 6, height: 6, marginTop: 11, borderRadius: radius.pill, backgroundColor: read ? "transparent" : colors.accent }} /> : null}
      <View style={{ flex: 1, gap: 6 }}>
        <Copy role="title2" lines={3}>{bookmark.title || site}</Copy>
        {summary ? <Copy tone="secondary" lines={2}>{summary}</Copy> : null}
        <Copy role="meta" tone="tertiary">{site}{bookmark.metadata?.readingTime ? ` · ${bookmark.metadata.readingTime} min read` : ""}</Copy>
        <Copy role="meta" tone="secondary">{place}{progress}</Copy>
      </View>
    </Pressable>
    {/* Lines the dots up with the title and the page margin. The target keeps its size. */}
    {onActions ? <IconButton style={{ marginTop: -8, marginRight: -12 }} ref={actions} icon={Ellipsis} label={`Actions for ${bookmark.title || (Platform.OS === "ios" ? site : "save")}`} onPress={() => onActions(bookmark, actions)} /> : null}
  </View>;
}
