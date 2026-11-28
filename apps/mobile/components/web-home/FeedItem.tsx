import React, { useContext, useEffect, useRef, useState } from "react";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { Image, Linking, Pressable, Share, Text, View } from "react-native";
import { ChevronDown, ChevronUp, Heart, MessageCircle, Bookmark as SaveIcon, Share as ShareIcon, MoreHorizontal, Lock } from "lucide-react-native";
import type { FeedItem as FeedEntry } from "@cosmic-dolphin/api-client";
import { useRouter } from "expo-router";
import { radius } from "@/constants/theme";
import { MobileAPI } from "@/lib/mobile-api";
import { bookmarkRoute } from "@/lib/bookmark-route";
import type { FeedCardActions } from "@/components/FeedCard";
import { useAuth } from "@/contexts/AuthContext";
import { SwipeableCard } from "@/components/SwipeableCard";
import { openOriginal } from "@/components/BookmarkFailure";
import { Action, Copy } from "./Primitives";
import { homeRow, identitySlot, socialCount, type HomeHeart, type HomeRow } from "./data";
import { useWebTheme, webSansFont, webText } from "./theme";

export function Favicon({ domain, uri }: { domain: string; uri?: string }) {
  const { colors } = useWebTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const slot = identitySlot(domain);
  const palette = colors as unknown as Record<string, string>;
  return <View accessible={false} style={{ width: 16, height: 16, borderRadius: radius.xs, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: uri && !failed ? colors.bgInset : palette[`id${slot}Bg`] }}>
    {uri && !failed ? <Image source={{ uri }} onError={() => setFailed(true)} style={{ width: 16, height: 16 }} resizeMode="contain" />
      : <Text style={{ fontFamily: "InterSemibold", fontSize: 9, lineHeight: 12, color: palette[`id${slot}`] }}>{domain.replace(/^www\./, "").slice(0, 1).toUpperCase()}</Text>}
  </View>;
}
function Dot() {
  const { colors } = useWebTheme();
  return <View accessible={false} style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} />;
}

/** Footer controls are 44pt and carry no slop, so a wrapped second line never overlaps the first. */
const TARGET = { minHeight: 44, minWidth: 44 } as const;

function SourceLine({ row }: { row: HomeRow }) {
  const { colors } = useWebTheme();
  const label = [webText("meta"), { fontFamily: webSansFont(500), lineHeight: 24, color: colors.fgSecondary }];
  return <View style={{ minHeight: 24, marginBottom: -4, flexDirection: "row", alignItems: "center", gap: 8 }}>
    {row.source.url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open original source: ${row.source.label}`} onPress={() => openOriginal(row.source.url!)}
      style={{ flexShrink: 1, minHeight: 44, marginTop: -12, paddingTop: 12, justifyContent: "center" }}>
      <Text maxFontSizeMultiplier={32 / 24} style={label}>{row.source.label}</Text>
    </Pressable> : <Text maxFontSizeMultiplier={32 / 24} style={[label, { flexShrink: 1 }]}>{row.source.label}</Text>}
    {row.age ? <><Dot /><Text numberOfLines={1} maxFontSizeMultiplier={32 / 24} style={[webText("meta"), { flexShrink: 0, lineHeight: 24, color: colors.fgTertiary }]}>{row.age}</Text></> : null}
  </View>;
}

function Brief({ row, expanded }: { row: HomeRow; expanded: boolean }) {
  const { colors } = useWebTheme();
  const text = row.text;
  const note = { backgroundColor: colors.bgSubtle, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 };
  if (text.kind === "cosmic" || text.kind === "publisher") {
    const shown = expanded ? text.preview.full : text.preview.first;
    return <Text style={[webText("body"), { color: text.kind === "cosmic" ? colors.fg : colors.fgSecondary }]}>
      {text.kind === "publisher" ? <Text style={[webText("meta"), { fontFamily: webSansFont(500), color: colors.fgTertiary }]}>Page description · </Text> : null}
      {shown}
    </Text>;
  }
  if (text.kind === "private") return <View style={[note, { flexDirection: "row", gap: 8 }]}><Lock size={14} strokeWidth={1.7} color={colors.warning} style={{ marginTop: 1 }} />
    <Copy style={{ flex: 1, fontSize: 13, lineHeight: 19.5 }}><Text style={{ fontFamily: "InterMedium", color: colors.fg }}>Private link.</Text>{" Cosmic couldn't read this page. Your title is shown."}</Copy></View>;
  if (text.kind === "failed") return <View accessibilityRole="text" style={[note, { gap: 8, alignItems: "flex-start" }]}>
    <Copy style={{ fontSize: 13, lineHeight: 19.5 }}><Text style={{ fontFamily: "InterMedium", color: colors.fg }}>{"Cosmic couldn't read this page."}</Text>{" Your link is safe. Open the original, or open the bookmark to paste its text."}</Copy>
    {row.source.url ? <Action label="Open original" onPress={() => openOriginal(row.source.url!)} style={{ ...TARGET, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bgPanel }} hitSlop={0}>Open original</Action> : null}
  </View>;
  return null;
}

function Attribution({ actor }: { actor: NonNullable<HomeRow["actor"]> }) {
  const { colors } = useWebTheme();
  const palette = colors as unknown as Record<string, string>;
  const slot = identitySlot(actor.name);
  return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 7, minHeight: 24 }}>
    <Pressable onPress={() => void Linking.openURL(`${process.env.EXPO_PUBLIC_SITE_URL || "https://cosmic-dolphin.com"}/u/${encodeURIComponent(actor.handle)}`)} accessibilityRole="link" accessibilityLabel={`${actor.name} ${actor.action}`} style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44 }}>
      <View style={{ width: 22, height: 22, borderRadius: radius.pill, backgroundColor: palette[`id${slot}Bg`], alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {actor.pictureUrl ? <Image source={{ uri: actor.pictureUrl }} style={{ width: 22, height: 22 }} /> : <Text style={{ fontFamily: "InterSemibold", fontSize: 9, color: palette[`id${slot}`] }}>{actor.name.split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase()}</Text>}
      </View>
      <Text style={[webText("meta"), { color: colors.fgSecondary }]}><Text style={{ fontFamily: webSansFont(500), color: colors.fg }}>{actor.name}</Text>{` ${actor.action}`}</Text>
    </Pressable>
  </View>;
}

export function HeartAction({ heart, title, offline, onLike }: { heart: HomeHeart; title: string; offline: boolean; onLike: () => void }) {
  if (!heart.known) return <Action label="Likes unavailable" icon={Heart} disabled style={TARGET} hitSlop={0}>{heart.count ? socialCount(heart.count) : null}</Action>;
  return <Action label={`Like on ${title}`} icon={Heart} tone="like" selected={heart.liked} disabled={offline || heart.pending} onPress={onLike} style={TARGET} hitSlop={0}>{heart.count ? socialCount(heart.count) : null}</Action>;
}

export interface HomeRowState { heart: HomeHeart; expanded: boolean; onToggle: () => void; onLike: () => void }

export function NativeFeedItem({ item, actions = {}, offline = false, onError, onComment, heart, expanded = false, onToggle, onLike }: {
  onComment?: () => void; item: FeedEntry; actions?: FeedCardActions; offline?: boolean; onError: (message: string) => void;
} & Partial<HomeRowState> & Pick<HomeRowState, "heart" | "onLike">) {
  const { colors } = useWebTheme();
  const { user } = useAuth();
  const router = useRouter();
  const fixture = useContext(HomeFeedFixtureContext);
  const bookmark = item.bookmark;
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (item.digest) return <NativeDigest item={item} heart={heart} offline={offline} onLike={onLike} onMore={actions.more} onOpen={() => router.push({ pathname: "/topic", params: { id: `digest:${item.digest!.id}` } })} />;
  const row = homeRow(item, __DEV__ ? fixture?.now : undefined);
  if (!bookmark || !row) return null;
  const share = async () => {
    if (!user || !row.shareUrl) return;
    try { if (alive.current) await Share.share({ url: row.shareUrl, message: row.shareUrl }); }
    catch { if (alive.current) onError("Couldn't share this save."); }
  };
  const save = async () => {
    if (!user || saving || saved) return;
    setSaving(true);
    try { await MobileAPI.saveRecommendation(bookmark.id, user.id); if (alive.current) setSaved(true); }
    catch { if (alive.current) onError("Couldn't save this link. Try again."); }
    finally { if (alive.current) setSaving(false); }
  };
  const canOpen = row.opens !== "unavailable";
  const open = () => { if (canOpen) router.push(bookmarkRoute(item)); };
  const expandable = (row.text.kind === "cosmic" || row.text.kind === "publisher") && row.text.preview.more;
  const unread = row.text.kind === "failed" || row.text.kind === "private";
  const own = row.own;
  return <SwipeableCard id={bookmark.id} done={own ? actions.done : undefined} tonight={own ? actions.tonight : undefined}>
    <View testID={`feed-card-${bookmark.id}`} style={{ marginHorizontal: -12, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4, gap: 4, borderBottomWidth: 1, borderColor: colors.border }}>
      <SourceLine row={row} />
      <View style={{ gap: 4 }}>
        <Pressable onPress={canOpen ? open : undefined} disabled={!canOpen} onLongPress={actions.more} accessibilityRole={canOpen ? "button" : "header"} accessibilityLabel={canOpen ? `Open ${row.title}` : row.title}
          accessibilityActions={own ? [{ name: "done", label: "Mark done" }, { name: "later", label: "Later" }, { name: "more", label: "More actions" }] : [{ name: "more", label: "More actions" }]}
          onAccessibilityAction={event => { const name = event.nativeEvent.actionName; if (own && name === "done") actions.done?.(); else if (own && name === "later") actions.later?.(); else if (name === "more") actions.more?.(); }}
          style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={[webText("title2"), { color: colors.fg }]}>{row.title}</Text>
        </Pressable>
        <Brief row={row} expanded={expanded} />
      </View>
      {row.actor ? <Attribution actor={row.actor} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", columnGap: 8, rowGap: 4, marginHorizontal: -8 }}>
        {expandable ? <Action label={`${expanded ? "Collapse" : "Expand"} ${row.text.kind === "publisher" ? "page description" : "brief"}: ${row.title}`} expanded={expanded} onPress={onToggle} style={TARGET} hitSlop={0}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: "InterMedium", fontSize: 12.5, lineHeight: 12.5, color: colors.fgSecondary }}>{expanded ? "Collapse" : "Expand"}</Text>
            {expanded ? <ChevronUp size={14} strokeWidth={1.7} color={colors.fgSecondary} /> : <ChevronDown size={14} strokeWidth={1.7} color={colors.fgSecondary} />}
          </View>
        </Action> : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          {unread ? <View style={{ flex: 1 }} /> : <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
            <HeartAction heart={heart} title={row.title} offline={offline} onLike={onLike} />
            <Action label={`Comments on ${row.title}`} icon={MessageCircle} onPress={onComment ?? open} style={TARGET} hitSlop={0}>{row.commentCount ? socialCount(row.commentCount) : null}</Action>
            {own ? null : <Action label={saved ? "Saved" : "Save"} icon={SaveIcon} selected={saved} disabled={offline || saved || saving} onPress={save} style={TARGET} hitSlop={0}>{saved ? "Saved" : "Save"}</Action>}
            {row.shareUrl ? <Action label={`Share on ${row.title}`} icon={ShareIcon} disabled={offline} onPress={share} style={TARGET} hitSlop={0} /> : null}
          </View>}
          <Action label={`More actions for ${row.title}`} icon={MoreHorizontal} onPress={actions.more} style={TARGET} hitSlop={0} />
        </View>
      </View>
    </View>
  </SwipeableCard>;
}

function NativeDigest({ item, heart, onLike, onOpen, offline, onMore }: { item: FeedEntry; heart: HomeHeart; onLike: () => void; onOpen: () => void; offline: boolean; onMore?: () => void }) {
  const { colors } = useWebTheme();
  const router = useRouter();
  const digest = item.digest!;
  return <View testID={`feed-digest-${digest.id}`} style={{ marginVertical: 16, padding: 20, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.bgPanel }}>
    <Copy style={{ fontFamily: "InterSemibold", fontSize: 12.5, lineHeight: 17.5, marginBottom: 2 }}>This week in your library</Copy>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open digest: ${digest.title}`} onPress={onOpen} onLongPress={onMore} style={{ minHeight: 44, justifyContent: "center", marginBottom: 4 }}>
      <Text style={[webText("title2"), { color: colors.fg }]}>{digest.title}</Text>
    </Pressable>
    <Copy style={{ fontSize: 14, lineHeight: 22.4 }}>{digest.summary}</Copy>
    <View style={{ marginTop: 12, gap: 11 }}>{digest.keyPoints.map((point, i) => <View key={i} style={{ flexDirection: "row", gap: 11 }}><View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: colors.fgTertiary, marginTop: 9 }} />
      <Copy style={{ flex: 1, fontSize: 14, lineHeight: 21.7 }}>{point.term ? <Text style={{ fontFamily: "InterMedium", color: colors.fg }}>{`${point.term} `}</Text> : null}{point.text}</Copy></View>)}</View>
    <View style={{ borderTopWidth: 1, borderColor: colors.border, marginTop: 16, paddingTop: 14, gap: 8 }}>
      <View accessibilityLabel="Digest sources" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 7 }}><Copy role="meta">Built from</Copy>
        {digest.sources.map((source, index) => <View key={source.bookmarkId} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>{index ? <Dot /> : null}
          <Pressable accessibilityRole="link" accessibilityLabel={`Open digest source: ${source.title}`} onPress={() => router.push(`/bookmark/${source.bookmarkId}`)} style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44 }}>
            <Favicon domain={source.domain} uri={source.faviconUrl} /><Copy role="meta" style={{ color: colors.fg, fontFamily: "InterMedium" }}>{source.domain}</Copy>
          </Pressable></View>)}
      </View>
      <View style={{ flexDirection: "row", marginLeft: -8 }}>
        <HeartAction heart={heart} title={digest.title} offline={offline} onLike={onLike} />
      </View>
    </View>
  </View>;
}
