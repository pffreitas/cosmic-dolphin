import React, { useContext, useEffect, useRef, useState } from "react";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { Linking, Pressable, Share, Text, View } from "react-native";
import { ArrowUpRight, Heart, MessageCircle, Bookmark as SaveIcon, Share as ShareIcon, Ellipsis, Lock } from "lucide-react-native";
import type { FeedItem as FeedEntry } from "@cosmic-dolphin/api-client";
import { useRouter } from "expo-router";
import { radius } from "@/constants/theme";
import { MobileAPI } from "@/lib/mobile-api";
import { bookmarkRoute } from "@/lib/bookmark-route";
import type { StoryActions } from "@/lib/bookmark-actions";
import { useAuth } from "@/contexts/AuthContext";
import { KeyPoints } from "@/components/KeyPoints";
import { SwipeableCard } from "@/components/SwipeableCard";
import { openOriginal, ORIGINAL_NOT_OPENED } from "@/lib/open-original";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { FaviconChip } from "@/components/ui/FaviconChip";
import { IconButton } from "@/components/ui/IconButton";
import { ICON_STROKE, sansFont, TARGET, textStyle, useTheme } from "@/components/ui/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { homeRow, identitySlot, socialCount, type HomeHeart, type HomeRow } from "./data";
import { Hero, useHero } from "./Hero";
import { serifFont } from "@/constants/fonts";

function Dot() {
  const { colors } = useTheme();
  return <View accessible={false} style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} />;
}

export function SourceInitial({ label, domain = label, small }: { label: string; domain?: string; small?: boolean }) {
  const { colors } = useTheme();
  const slot = identitySlot(domain) as 1 | 2 | 3 | 4 | 5;
  const size = small ? 20 : 24;
  return <View accessible={false} style={{ width: size, height: size, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors[`id${slot}Bg`] }}>
    {/* cd-type-allow: a letter drawn as a picture; SourceMark replaces it */}
    <Text accessible={false} allowFontScaling={false} style={{ fontFamily: serifFont(13, 600), fontSize: 13, lineHeight: 16, color: colors[`id${slot}`] }}>{Array.from(label)[0]?.toUpperCase()}</Text>
  </View>;
}

function SourceLine({ row, onOriginal }: { row: HomeRow; onOriginal: () => void }) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const label = [textStyle("meta"), { fontFamily: sansFont(500), lineHeight: 24, color: colors.fgSecondary }];
  return <View style={{ minHeight: 24, marginBottom: -4, flexDirection: "row", alignItems: "center", gap: 8 }}>
    <SourceInitial label={row.source.label} domain={row.source.domain} />
    {row.source.url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open original source: ${row.source.label}`} onPress={onOriginal}
      {...focusEvents} style={[{ flexShrink: 1, minWidth: TARGET, minHeight: TARGET, marginVertical: -(TARGET - 24) / 2, flexDirection: "row", alignItems: "center", gap: 3 }, focusStyle]}>
      <Text maxFontSizeMultiplier={32 / 24} style={[label, { flexShrink: 1 }]}>{row.source.label}</Text>
      <ArrowUpRight size={12} strokeWidth={ICON_STROKE} color={colors.fgTertiary} />
    </Pressable> : <Text maxFontSizeMultiplier={32 / 24} style={[label, { flexShrink: 1 }]}>{row.source.label}</Text>}
    {row.age ? <><Dot /><Text numberOfLines={1} maxFontSizeMultiplier={32 / 24} style={[textStyle("meta"), { flexShrink: 0, lineHeight: 24, color: colors.fgTertiary }]}>{row.age}</Text></> : null}
  </View>;
}

const PUBLISHER_LABEL = "Page description";

/** The pair's opener, or the labelled first sentence of the original text. */
export function OpenerText({ row }: { row: HomeRow }) {
  const { text, opener } = row;
  const preview = text.kind === "cosmic" || text.kind === "publisher" ? text.preview.first : undefined;
  if (!opener && !preview) return null;
  return <Copy role="body" tone="secondary">
    {!opener && text.kind === "publisher" ? <Copy role="meta" tone="tertiary" strong>{`${PUBLISHER_LABEL} · `}</Copy> : null}
    {opener ?? preview}
  </Copy>;
}

function Opener({ row, onOriginal }: { row: HomeRow; onOriginal: () => void }) {
  const { colors } = useTheme();
  const { kind } = row.text;
  const note = { backgroundColor: colors.bgSubtle, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 };
  if (kind === "private") return <View style={[note, { flexDirection: "row", gap: 8 }]}><Lock size={14} strokeWidth={ICON_STROKE} color={colors.warning} style={{ marginTop: 3 }} />
    <View style={{ flex: 1 }}><Copy tone="secondary"><Copy strong>Private link.</Copy>{" Cosmic couldn't read this page. Your title is shown."}</Copy></View></View>;
  if (kind === "failed") return <View accessibilityRole="text" style={[note, { gap: 10, alignItems: "flex-start" }]}>
    <Copy tone="secondary"><Copy strong>{"Cosmic couldn't read this page."}</Copy>{" Your link is safe. Open the original, or open the bookmark to paste its text."}</Copy>
    {row.source.url ? <Button size="small" onPress={onOriginal} style={{ marginBottom: 6 }}>Open original</Button> : null}
  </View>;
  return <OpenerText row={row} />;
}

/** The original text, whole, in place of the opener. */
function OriginalText({ label, full }: { label: string; full: string }) {
  const { colors } = useTheme();
  return <View style={{ gap: 4, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.bgSubtle }}>
    <Copy role="meta" tone="secondary" strong>{label}</Copy>
    <Copy role="reader">{full}</Copy>
  </View>;
}

function Attribution({ actor }: { actor: NonNullable<HomeRow["actor"]> }) {
  const { focusStyle, ...focusEvents } = useControlFocus();
  return <Pressable {...focusEvents} onPress={() => void Linking.openURL(`${process.env.EXPO_PUBLIC_SITE_URL || "https://cosmic-dolphin.com"}/u/${encodeURIComponent(actor.handle)}`)} accessibilityRole="link" accessibilityLabel={`${actor.name} ${actor.action}`}
    style={[{ alignSelf: "flex-start", maxWidth: "100%", minHeight: TARGET, flexDirection: "row", alignItems: "center", gap: 7 }, focusStyle]}>
    <Avatar name={actor.name} uri={actor.pictureUrl} size={22} />
    <View style={{ flexShrink: 1 }}><Copy role="meta" tone="secondary"><Copy role="meta" strong>{actor.name}</Copy>{` ${actor.action}`}</Copy></View>
  </Pressable>;
}

function HeartAction({ heart, title, offline, onLike }: { heart: HomeHeart; title: string; offline: boolean; onLike: () => void }) {
  const text = heart.count ? socialCount(heart.count) : undefined;
  if (!heart.known) return <IconButton label="Likes unavailable" icon={Heart} text={text} disabled onPress={onLike} />;
  return <IconButton label={`Like on ${title}`} icon={Heart} tone="like" text={text} selected={heart.liked} disabled={offline || heart.pending} onPress={onLike} />;
}

export interface HomeRowState { heart: HomeHeart; expanded: boolean; onToggle: () => void; onLike: () => void }

export function NativeFeedItem({ item, actions = {}, offline = false, onError, onComment, heart, expanded = false, onToggle, onLike, onOpen, openRef, saved = false, onSaved }: {
  /** Kept by the list, so a pressed Save survives scrolling away. */
  saved?: boolean; onSaved?: () => void;
  /** Called before the story or digest opens, so Home can come back to it. */
  onOpen?: () => void; openRef?: React.Ref<View>;
  onComment?: (anchor: React.RefObject<View | null>) => void; item: FeedEntry; actions?: StoryActions; offline?: boolean; onError: (message: string) => void;
} & Partial<HomeRowState> & Pick<HomeRowState, "heart" | "onLike">) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const fixture = useContext(HomeFeedFixtureContext);
  const more = useRef<View>(null);
  const comments = useRef<View>(null);
  const { focusStyle, ...focusEvents } = useControlFocus();
  const openMenu = actions.more && (() => actions.more!(more));
  const bookmark = item.bookmark;
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const row = homeRow(item, __DEV__ ? fixture?.now : undefined);
  const hero = useHero(row?.image);
  if (item.digest) return <NativeDigest item={item} heart={heart} offline={offline} onLike={onLike} onMore={openMenu} openRef={openRef} onOpen={() => { onOpen?.(); router.push({ pathname: "/topic", params: { id: `digest:${item.digest!.id}` } }); }} />;
  if (!bookmark || !row) return null;
  const share = async () => {
    if (!user || !row.shareUrl) return;
    try { if (alive.current) await Share.share({ url: row.shareUrl, message: row.shareUrl }); }
    catch { if (alive.current) onError("Couldn't share this save."); }
  };
  const save = async () => {
    if (!user || saving || saved) return;
    setSaving(true);
    try { await MobileAPI.saveRecommendation(bookmark.id, user.id); onSaved?.(); }
    catch { if (alive.current) onError("Couldn't save this link. Try again."); }
    finally { if (alive.current) setSaving(false); }
  };
  const original = () => { if (row.source.url) void openOriginal(row.source.url).then(opened => { if (!opened && alive.current) onError(ORIGINAL_NOT_OPENED); }); };
  const canOpen = row.opens !== "unavailable";
  const open = () => { if (canOpen) { onOpen?.(); router.push(fixture?.reader?.(item) ?? bookmarkRoute(item)); } };
  const source = row.text.kind === "cosmic" || row.text.kind === "publisher" ? row.text.preview : undefined;
  const expandable = !!source && (!!row.opener || source.more);
  const opened = expandable && expanded;
  const toggleName = opened ? "Less" : row.text.kind === "publisher" ? "Description" : "Brief";
  const unread = row.text.kind === "failed" || row.text.kind === "private";
  const own = row.own;
  return <SwipeableCard id={bookmark.id} done={own ? actions.done : undefined} tonight={own ? actions.tonight : undefined}>
    <View testID={`feed-card-${bookmark.id}`} style={{ marginHorizontal: -12, paddingHorizontal: 12, paddingTop: 20, paddingBottom: 8, gap: 8, borderBottomWidth: 1, borderColor: colors.border }}>
      <SourceLine row={row} onOriginal={original} />
      <View style={{ gap: 8 }}>
        <Pressable ref={openRef} {...focusEvents} onPress={canOpen ? open : undefined} disabled={!canOpen} onLongPress={openMenu} accessibilityRole={canOpen ? "button" : "header"} accessibilityLabel={canOpen ? `Open ${row.title}` : row.title}
          accessibilityActions={own ? [{ name: "done", label: "Mark as read" }, { name: "later", label: "Later" }, { name: "more", label: "More actions" }] : [{ name: "more", label: "More actions" }]}
          onAccessibilityAction={event => { const name = event.nativeEvent.actionName; if (own && name === "done") actions.done?.(); else if (own && name === "later") actions.later?.(); else if (name === "more") openMenu?.(); }}
          style={[{ minHeight: TARGET, justifyContent: "center" }, focusStyle]}>
          <Copy role="lead">{row.title}</Copy>
        </Pressable>
        {opened ? null : <Opener row={row} onOriginal={original} />}
      </View>
      {row.actor ? <Attribution actor={row.actor} /> : null}
      {hero.uri ? <Hero uri={hero.uri} onFail={hero.fail} /> : null}
      {opened ? <OriginalText label={row.text.kind === "publisher" ? PUBLISHER_LABEL : "Cosmic Brief"} full={source!.full} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 6, marginHorizontal: -10 }}>
        {expandable ? <Button size="small" variant="ghost" about={row.title} expanded={opened} onPress={() => onToggle?.()}>{toggleName}</Button> : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          {unread ? <View style={{ flex: 1 }} /> : <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
            <HeartAction heart={heart} title={row.title} offline={offline} onLike={onLike} />
            <IconButton ref={comments} label={`Comments on ${row.title}`} icon={MessageCircle} text={row.commentCount ? socialCount(row.commentCount) : undefined} onPress={onComment ? () => onComment(comments) : open} />
            {own ? null : <IconButton label={saved ? "Saved" : "Save"} icon={SaveIcon} text={saved ? "Saved" : "Save"} selected={saved} disabled={!saved && (offline || saving)} onPress={() => void save()} />}
            {row.shareUrl ? <IconButton label={`Share on ${row.title}`} icon={ShareIcon} disabled={offline} onPress={() => void share()} /> : null}
          </View>}
          {openMenu ? <IconButton ref={more} label={`More actions for ${row.title}`} icon={Ellipsis} onPress={openMenu} /> : null}
        </View>
      </View>
    </View>
  </SwipeableCard>;
}

function NativeDigest({ item, heart, onLike, onOpen, offline, onMore, openRef }: { openRef?: React.Ref<View>; item: FeedEntry; heart: HomeHeart; onLike: () => void; onOpen: () => void; offline: boolean; onMore?: () => void }) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const digest = item.digest!;
  return <View testID={`feed-digest-${digest.id}`} style={{ marginVertical: 16, padding: 20, paddingBottom: 8, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.bgPanel }}>
    <Copy role="meta" tone="secondary" strong>This week in your library</Copy>
    <Pressable ref={openRef} {...focusEvents} accessibilityRole="button" accessibilityLabel={`Open digest: ${digest.title}`} onPress={onOpen} onLongPress={onMore} style={[{ minHeight: TARGET, justifyContent: "center", marginBottom: 4 }, focusStyle]}>
      <Copy role="title2">{digest.title}</Copy>
    </Pressable>
    <Copy role="body" tone="secondary">{digest.summary}</Copy>
    <View style={{ marginTop: 12 }}><KeyPoints points={digest.keyPoints} /></View>
    <View style={{ borderTopWidth: 1, borderColor: colors.border, marginTop: 16, paddingTop: 14, gap: 8 }}>
      <View accessibilityLabel="Digest sources" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 }}><Copy role="meta" tone="secondary">Built from</Copy>
        {digest.sources.map(source => <DigestSource key={source.bookmarkId} source={source} />)}
      </View>
      <View style={{ flexDirection: "row", marginLeft: -8 }}>
        <HeartAction heart={heart} title={digest.title} offline={offline} onLike={onLike} />
      </View>
    </View>
  </View>;
}
function DigestSource({ source }: { source: NonNullable<FeedEntry["digest"]>["sources"][number] }) {
  const router = useRouter();
  const { focusStyle, ...focusEvents } = useControlFocus();
  return <Pressable {...focusEvents} accessibilityRole="link" accessibilityLabel={`Open digest source: ${source.title}`} onPress={() => router.push(`/bookmark/${source.bookmarkId}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: TARGET }, focusStyle]}>
    <FaviconChip domain={source.domain} uri={source.faviconUrl} /><Copy role="meta" strong>{source.domain}</Copy>
  </Pressable>;
}
