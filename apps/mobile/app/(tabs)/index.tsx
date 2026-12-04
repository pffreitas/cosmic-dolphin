import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { FlatList, Platform, RefreshControl, ScrollView, StatusBar, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import type { ContinueReadingItem, FeedItem, FeedScope, LikeResponse } from "@cosmic-dolphin/api-client";
import { Inbox, Link2, FileText, FolderTree } from "lucide-react-native";
import { radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCaptures } from "@/contexts/CaptureContext";
import { useHomeFeed } from "@/hooks/useHomeFeed";
import { useBookmarkActions } from "@/lib/bookmark-actions";
import { MobileAPI, nativeBookmark } from "@/lib/mobile-api";
import { bookmarkRoute } from "@/lib/bookmark-route";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { CaptureStatus } from "@/components/CaptureStatus";
import { CaptureFailureToast } from "@/components/CaptureFailureToast";
import { BookmarkActionSheets, type ActionSheet } from "@/components/BookmarkActionSheets";
import { Toast } from "@/components/Toast";
import { HomeComments } from "@/components/web-home/Comments";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { HomeToolbar } from "@/components/web-home/Chrome";
import { Action, Copy, Segmented } from "@/components/web-home/Primitives";
import { NativeFeedItem } from "@/components/web-home/FeedItem";
import { HOME_SCOPES, captureUrl, greeting, homeKey, homeList, homeRow, resolveHeart, scopeCopy, updatedAt, type HomeLikeRecord, type HomeRow } from "@/components/web-home/data";
import { useWebTheme, webText } from "@/components/web-home/theme";

/** Key every private field/request/confirmation by owner before the next paint. */
export default function HomeScreen() {
  const { user, ownerEpoch } = useAuth();
  return <HomeEdition key={`${user?.id ?? "signed-out"}:${ownerEpoch}`} />;
}
function HomeEdition() {
  const { user } = useAuth();
  const { colors } = useWebTheme();
  const [scope, setScope] = useState<FeedScope>("for_you");
  const feed = useHomeFeed(scope, { edition: true });
  const { controller, state: actionState } = useBookmarkActions(user?.id);
  const [commentsFor, setCommentsFor] = useState<FeedItem>();
  const [selection, setSelection] = useState<ActionSheet>();
  const [error, setError] = useState<string>();
  const fixture = useContext(HomeFeedFixtureContext);
  const [clock, setNow] = useState(() => new Date());
  const now = __DEV__ && fixture?.now ? fixture.now : clock;
  const list = useRef<FlatList<FeedItem>>(null);
  const { drain, changeError, captures } = useCaptures();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [likes, setLikes] = useState<Record<string, HomeLikeRecord>>({});
  const pendingLikes = useRef(new Map<string, number>());
  const operations = useRef(0);
  const scopeGeneration = useRef(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer); }, []);
  useFocusEffect(useCallback(() => {
    if (Platform.OS === "web") return;
    const entry = StatusBar.pushStackEntry({ barStyle: "light-content", backgroundColor: colors.skyBg, translucent: false });
    return () => StatusBar.popStackEntry(entry);
  }, [colors.skyBg]));
  useEffect(() => {
    if (feed.serverRead) controller.synchronize(feed.serverRead.bookmarks, feed.serverRead.sequence);
  }, [controller, feed.serverRead]);
  const actions = (item: FeedItem) => ({
    done: item.bookmark ? () => controller.done(item.bookmark!, true) : undefined,
    later: () => setSelection({ item, mode: "later" }),
    tonight: item.bookmark ? () => controller.later(item.bookmark!) : undefined,
    more: () => setSelection({ item, mode: "menu" }),
    save: () => controller.save(item),
  });
  const visible = feed.items.filter(item => controller.isVisible(item)).map(item => ({ ...item, bookmark: item.bookmark ? controller.view(item.bookmark) : undefined }))
    .filter(item => (item.type !== "own_save" && item.type !== "pending") || !item.bookmark?.readAt);
  const lastRefill = useRef<number>();
  useEffect(() => {
    const id = actionState.acknowledgedRemoval;
    if (!id || id === lastRefill.current) return;
    lastRefill.current = id;
    if (scope !== "for_you" || visible.some(item => item.bookmark && item.type !== "pending")) return;
    void feed.refresh({ retainItems: true, accepts: () => controller.acceptsAcknowledgement(id) });
  }, [actionState.acknowledgedRemoval, scope, visible, controller, feed.refresh]);
  const edition = homeList(visible);
  const hasCaptures = captures?.some(capture => !capture.bookmark || capture.bookmark.processingStatus === "processing" || !feed.items.some(item => item.bookmark?.id === capture.bookmark?.id)) || edition.saving.length > 0;
  const firstRun = scope === "for_you" && !actionState.pendingRemoval && !feed.refreshing && !hasCaptures && !visible.some(item => item.bookmark && item.type !== "pending") && !feed.loading && !feed.error && feed.counts?.all === 0 && feed.counts.archived === 0;
  const readerName = feed.readerName ?? user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? user?.email?.split("@")[0];
  const refresh = () => { void drain().catch(() => {}).then(() => feed.refresh()); };
  const entries = feed.loading ? [] : edition.rows;
  const shelves = feed.sections.flatMap(section => {
    const cards = section.items.flatMap(item => {
      const row = homeRow(item, now);
      return row && row.opens !== "unavailable" ? [{ row, href: bookmarkRoute(item) }] : [];
    });
    return cards.length ? [{ kind: section.kind, title: section.title, cards }] : [];
  });
  const shelved = new Set(shelves.flatMap(section => section.cards.map(({ row }) => row.key)));
  const listed = entries.filter(item => !shelved.has(homeKey(item)!));
  const openScope = (next: FeedScope) => { if (next === scope) return; scopeGeneration.current++; setLikes(current => Object.fromEntries(Object.entries(current).filter(([, record]) => record.pending).map(([key, record]) => [key, { pending: record.pending }]))); setCommentsFor(undefined); setSelection(undefined); setError(undefined); setExpanded(new Set()); setScope(next); list.current?.scrollToOffset({ offset: 0, animated: false }); };
  const heartFor = (item: FeedItem) => {
    const key = homeKey(item)!;
    const subject = item.bookmark ?? item.digest!;
    const read = subject.isLikedByCurrentUser === undefined ? { known: false as const, count: subject.likeCount ?? 0 } : { known: true as const, liked: subject.isLikedByCurrentUser, count: subject.likeCount ?? 0 };
    return resolveHeart(read, feed.readSeq[key], likes[key], scopeGeneration.current);
  };
  const toggle = (key: string) => setExpanded(current => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next; });
  const like = async (item: FeedItem) => {
    const key = homeKey(item)!;
    const heart = heartFor(item);
    if (!user || !heart.known || heart.pending || feed.offline || pendingLikes.current.has(key)) return;
    const opId = ++operations.current;
    const liked = !heart.liked;
    const generation = scopeGeneration.current;
    const base = { liked: heart.liked, count: heart.count };
    pendingLikes.current.set(key, opId);
    setLikes(current => ({ ...current, [key]: { pending: { opId, generation, base, liked, count: Math.max(0, heart.count + (liked ? 1 : -1)) }, confirmed: current[key]?.confirmed } }));
    let reply: LikeResponse | undefined;
    try { reply = item.digest ? await MobileAPI.digestLike(item.digest.id, liked, user.id) : await MobileAPI.like(item.bookmark!.id, liked, user.id); }
    catch { reply = undefined; }
    if (!alive.current || pendingLikes.current.get(key) !== opId) return;
    pendingLikes.current.delete(key);
    if (generation !== scopeGeneration.current) {
      setLikes(current => { const next = { ...current }; delete next[key]; return next; });
      return;
    }
    const seq = nextReadingSequence();
    setLikes(current => ({ ...current, [key]: { confirmed: reply ? { liked: reply.isLikedByCurrentUser, count: reply.likeCount, seq } : { ...base, seq } } }));
    if (!reply) setError("Couldn't update that like.");
  };
  return <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: colors.bg }}>
    <HomeToolbar onError={setError} />
    <FlatList ref={list} data={listed} keyExtractor={item => homeKey(item)!} extraData={{ expanded, likes, offline: feed.offline }}
      style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: firstRun ? 48 : 40, paddingBottom: 112, backgroundColor: colors.bg }}
      refreshControl={<RefreshControl refreshing={feed.refreshing && !feed.loading} onRefresh={refresh} tintColor={colors.accent} />}
      onEndReached={() => { if (!feed.error) void feed.loadMore(); }} onEndReachedThreshold={0.5}
      ListHeaderComponent={<>
        {firstRun ? <FirstSave /> : <View style={{ gap: 28 }}>
          {feed.offline ? <InlineNotice message="You're offline. These are the items already loaded. Nothing new arrives, and likes and saves wait until you're back." /> : null}
          <View style={{ gap: 16, alignItems: "flex-start" }}>
            <View style={{ gap: 6, width: "100%" }}>
              <Copy style={{ fontFamily: "InterMedium", fontSize: 13, lineHeight: 13, minHeight: 14, color: colors.fgTertiary }}>{new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now)}</Copy>
              <Text accessibilityRole="header" style={[webText("edition"), { color: colors.fg }]}>{greeting(now, readerName)}</Text>
              <Copy style={{ fontSize: 13.5, lineHeight: 20.25 }}>{scopeCopy(scope)}{updatedAt(feed.computedAt, now) ? ` · ${updatedAt(feed.computedAt, now)}`.replaceAll(" ", "\u00a0") : ""}</Copy>
            </View>
            <Segmented value={scope} options={HOME_SCOPES} onChange={openScope} />
          </View>
          {hasCaptures ? <CaptureStatus appearance="web" loadedIds={feed.items.flatMap(item => item.bookmark ? [item.bookmark.id] : [])}
            pendingBookmarks={edition.saving.flatMap(item => item.bookmark ? [nativeBookmark(item.bookmark)] : [])}
            onCompleted={feed.refresh} failedActions={bookmark => actions({ type: "own_save", bookmark })} /> : null}
          {feed.resume.length ? <ContinueReading items={feed.resume.slice(0, 3)} /> : null}
          {shelves.map(section => <HomeShelf key={section.kind} section={section} />)}
          <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: feed.loading || !entries.length ? 28 : 0 }}>
            {(feed.loading || actionState.pendingRemoval || feed.refreshing && !entries.length) ? <HomeSkeleton /> : !entries.length && !feed.error ? <ScopeEmpty pending={!!hasCaptures} scope={scope} onReset={() => openScope("for_you")} /> : null}
          </View>
        </View>}
      </>}
      renderItem={({ item }) => <NativeFeedItem item={item} onComment={() => setCommentsFor(item)} actions={actions(item)} offline={feed.offline} onError={setError}
        heart={heartFor(item)} expanded={expanded.has(homeKey(item)!)} onToggle={() => toggle(homeKey(item)!)} onLike={() => { void like(item); }} />}
      ListFooterComponent={<View>
        {feed.error ? <InlineNotice message={feed.error} retry={feed.refresh} /> : null}
        {error ? <InlineNotice message={error} retry={() => setError(undefined)} /> : null}
        {feed.more ? <HomeSkeleton /> : !feed.loading && !firstRun && !feed.hasMore && !feed.error && entries.length ? <Copy role="meta" style={{ paddingTop: 24, color: colors.fgTertiary }}>{"That's everything for now."}</Copy> : null}
      </View>} />
    {commentsFor?.bookmark ? <HomeComments key={commentsFor.bookmark.id} item={commentsFor} offline={feed.offline} onClose={() => setCommentsFor(undefined)} /> : null}
    <FloatingNavigation counts={feed.counts ?? null} />
    <CaptureFailureToast message={changeError} />
    <Toast message={actionState.toast?.message} undo={actionState.toast?.undo} close={controller.closeToast} />
    <BookmarkActionSheets selection={selection} accountId={user?.id} controller={controller} onChange={setSelection} onClose={() => setSelection(undefined)} />
  </SafeAreaView>;
}
function ContinueReading({ items }: { items: ContinueReadingItem[] }) {
  const { colors } = useWebTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  return <View style={{ gap: 12 }}>
    <Copy role="section" style={{ color: colors.fg }}>Pick up where you left off</Copy>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={(width - 32) * 0.78 + 12} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
      {items.map(item => {
        const percent = Math.max(0, Math.min(100, item.progress.percent));
        const minutes = item.bookmark.metadata?.readingTime;
        const left = minutes ? Math.max(1, Math.ceil(minutes * (1 - percent / 100))) : undefined;
        return <View key={item.bookmark.id} style={{ flexShrink: 0, width: (width - 32) * 0.78, minWidth: (width - 32) * 0.78, maxWidth: (width - 32) * 0.78, minHeight: 102, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.bgPanel, paddingHorizontal: 16, paddingVertical: 14, gap: 14 }}>
          <Action label={`Continue reading: ${item.bookmark.title}`} onPress={() => router.push(`/reader/${item.bookmark.id}`)} style={{ width: "100%", paddingHorizontal: 0, justifyContent: "flex-start", minHeight: 0 }}><Text numberOfLines={2} style={[webText("title3"), { flexShrink: 1, color: colors.fg }]}>{item.bookmark.title}</Text></Action>
          <View style={{ marginTop: "auto", flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.bgInset }}><View style={{ height: 4, borderRadius: radius.pill, width: `${percent}%`, backgroundColor: colors.accent }} /></View>
            <Copy role="meta" style={{ lineHeight: 12.5, color: colors.fgTertiary }}>{left ? `${left} min left` : `${percent}% read`}</Copy>
          </View>
        </View>;
      })}
    </ScrollView>
  </View>;
}
function HomeShelf({ section }: { section: {
  title: string;
  cards: { row: HomeRow; href: Href }[];
} }) {
  const { colors } = useWebTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const card = (width - 32) * 0.68;
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={[webText("section"), { color: colors.fg }]}>{section.title}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={card + 12} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
      {section.cards.map(({ row, href }) => <View key={row.key} style={{ flexShrink: 0, width: card, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.bgPanel }}>
        <Action label={[row.title, row.source.label, row.age].filter(Boolean).join(", ")} onPress={() => router.push(href)} hitSlop={0}
          style={{ flex: 1, minHeight: 100, flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.md }}>
          <Text numberOfLines={2} style={[webText("title3"), { color: colors.fg }]}>{row.title}</Text>
          <View style={{ marginTop: "auto", flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Copy role="meta" lines={1} style={{ flexShrink: 1, lineHeight: 12.5, color: colors.fgTertiary }}>{row.source.label}</Copy>
            {row.age ? <><View style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /><Copy role="meta" lines={1} style={{ flexShrink: 0, lineHeight: 12.5, color: colors.fgTertiary }}>{row.age}</Copy></> : null}
          </View>
        </Action>
      </View>)}
    </ScrollView>
  </View>;
}
function InlineNotice({ message, retry }: { message: string; retry?: () => void }) {
  const { colors } = useWebTheme();
  return <View accessibilityRole="alert" style={{ padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle, gap: 8 }}><Copy>{message}</Copy>{retry ? <Action label="Retry" onPress={retry}>Retry</Action> : null}</View>;
}
function ScopeEmpty({ scope, onReset, pending }: { scope: FeedScope; onReset: () => void; pending?: boolean }) {
  const router = useRouter();
  const { colors } = useWebTheme();
  const title = scope === "following" ? "Nobody you follow has shared anything yet." : scope === "unread" ? "You're caught up." : pending ? "Your link is being prepared." : "You're caught up for now.";
  const description = scope === "following" ? "Following shows public saves from the people you follow. Explore is where you find them." : scope === "unread" ? "Unread is every save you haven't opened, newest first. Read ones stay in your library." : pending ? "Reading picks will appear when available." : "No more reading picks right now. Save a link to bring something new into your library.";
  return <View style={{ paddingHorizontal: 24, paddingVertical: 48, backgroundColor: colors.bgSubtle, borderRadius: radius.md, gap: 12, alignItems: "center" }}>
    <Inbox size={20} strokeWidth={1.7} color={colors.fgTertiary} />
    <View style={{ gap: 6 }}><Copy role="title3" style={{ color: colors.fg, textAlign: "center" }}>{title}</Copy><Copy style={{ textAlign: "center" }}>{description}</Copy></View>
    {scope !== "for_you" ? <View style={{ paddingTop: 4 }}><Action primary label={scope === "following" ? "Find people on Explore" : "Back to For you"} onPress={scope === "following" ? () => router.push("/explore") : onReset}>{scope === "following" ? "Find people on Explore" : "Back to For you"}</Action></View> : !pending ? <FirstSave compact /> : null}
  </View>;
}
function FirstSave({ compact = false }: { compact?: boolean }) {
  const { colors } = useWebTheme();
  const { save } = useCaptures();
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string>();
  const submit = async () => {
    const normalized = captureUrl(url);
    if (!normalized) { setInvalid(true); return; }
    setUrl("");
    try { await save({ sourceUrl: normalized, captureSource: "save_sheet", capturePlatform: "unknown" }); }
    catch { setError("Couldn't save this link. Try again."); }
  };
  const saveForm = <>
      <View style={{ flexDirection: "row", gap: 8 }}><TextInput accessibilityLabel="Link to save" placeholder="https://" placeholderTextColor={colors.fgTertiary} value={url} onChangeText={text => { setUrl(text); setInvalid(false); }} onSubmitEditing={() => { void submit(); }} autoCapitalize="none" keyboardType="url" returnKeyType="go"
        style={{ flex: 1, minWidth: 0, height: 40, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: radius.md, backgroundColor: colors.bgPanel, borderColor: invalid ? colors.danger : colors.borderStrong, fontFamily: "Inter", fontSize: 14, color: colors.fg }} />
        <Action label="Save link" primary onPress={() => { void submit(); }} style={{ paddingHorizontal: 24, minHeight: 40 }}><Copy maxFontSizeMultiplier={1.3} style={{ fontFamily: "InterMedium", fontSize: 14, lineHeight: 14, color: colors.accentFg }}>Save link</Copy></Action></View>
      {invalid || error ? <Copy role="meta" style={{ color: colors.danger }}>{error || "That doesn't look like a link. It needs a domain, like example.com/article."}</Copy> : null}
</>;
  if (compact) return <View style={{ alignSelf: "stretch", gap: 8 }}>{saveForm}</View>;

  const steps = [
    { Icon: Link2, title: "It lands in your library", body: "A row appears the moment you paste — readable before anything else happens." },
    { Icon: FileText, title: "Cosmic writes a brief", body: "A short summary and the points worth keeping, naming the page it came from." },
    { Icon: FolderTree, title: "It gets filed, and Home fills in", body: "Collections form as you save; move anything and it stays where you put it." },
  ];
  return <View style={{ paddingVertical: 40, gap: 48 }}>
    <View style={{ gap: 24 }}>
      <View style={{ gap: 12 }}><Text accessibilityRole="header" style={[webText("display"), { color: colors.fg }]}>Save your first link.</Text>
        <Copy role="body" style={{ lineHeight: 24 }}>Paste a URL and it is yours in a second — summarised, tagged and filed while you carry on. Home fills in as you save.</Copy></View>
      {saveForm}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}><Copy role="meta" style={{ color: colors.fgTertiary }}>Try one of these</Copy>
        {["every.to", "stratechery.com", "arxiv.org"].map(source => <Action key={source} label={source} onPress={() => setUrl(`https://${source}`)} style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSubtle, paddingHorizontal: 12 }}>{source}</Action>)}
      </View>
    </View>
    <View accessibilityLabel="What happens when you save" style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSubtle, overflow: "hidden" }}>
      {steps.map(({ Icon, title, body }, index) => <View key={title} style={{ flexDirection: "row", gap: 16, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: index === 2 ? 0 : 1, borderColor: colors.border }}>
        <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgPanel }}><Icon size={16} strokeWidth={1.7} color={colors.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}><Copy style={{ fontFamily: "InterSemibold", lineHeight: 20.25, color: colors.fg }}><Text style={{ color: colors.fgTertiary }}>{index + 1}.</Text> {title}</Copy><Copy style={{ fontSize: 13, lineHeight: 19.5 }}>{body}</Copy></View>
      </View>)}
    </View>
  </View>;
}
function HomeSkeleton() {
  const { colors } = useWebTheme();
  const line = (width: number, height: number) => ({ width: `${width * 100}%` as const, height, borderRadius: radius.xs, backgroundColor: colors.bgInset });
  return <View accessibilityLabel="Loading your feed">
    {[0, 1, 2].map(row => <View key={row} style={{ gap: 8, paddingTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.border }}>
      <View style={line(0.4, 11)} /><View style={line(0.86, 20)} /><View style={line(0.52, 20)} /><View style={line(0.92, 11)} />
    </View>)}
  </View>;
}
