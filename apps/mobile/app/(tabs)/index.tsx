import React, { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { FlatList, Platform, RefreshControl, ScrollView, StatusBar, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { ContinueReadingItem, FeedItem, LikeResponse } from "@cosmic-dolphin/api-client";
import { Inbox, Link2, FileText, FolderTree } from "lucide-react-native";
import { radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCaptures } from "@/contexts/CaptureContext";
import { useHomeFeed } from "@/hooks/useHomeFeed";
import { HomeMeasure, useHomeReturn } from "@/hooks/useHomeReturn";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useBookmarkActions } from "@/lib/bookmark-actions";
import { homeRemovals, removalReach } from "@/lib/home-removals";
import { MobileAPI, nativeBookmark } from "@/lib/mobile-api";
import { bookmarkRoute } from "@/lib/bookmark-route";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { CaptureStatus } from "@/components/CaptureStatus";
import { CaptureFailureToast } from "@/components/CaptureFailureToast";
import { BookmarkActionSheets, type ActionSheet } from "@/components/BookmarkActionSheets";
import { Toast } from "@/components/Toast";
import { HomeComments } from "@/components/web-home/Comments";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { AppShell } from "@/components/AppShell";
import { Action, Copy } from "@/components/web-home/Primitives";
import { NativeFeedItem } from "@/components/web-home/FeedItem";
import { HomeShelf } from "@/components/web-home/HomeShelf";
import { captureUrl, homeKey, resolveHeart, type HomeLikeRecord } from "@/components/web-home/data";
import { isSaving, placeHome, visibleBlocks, type HomeBlock, type RemovalReach } from "@/components/web-home/placement";
import { useWebTheme, webText } from "@/components/web-home/theme";

/** Key every private field/request/confirmation by owner before the next paint. */
export default function HomeScreen() {
  const { user, ownerEpoch } = useAuth();
  return <Home key={`${user?.id ?? "signed-out"}:${ownerEpoch}`} />;
}
const bookmarkIds = (items: FeedItem[]) => items.flatMap(item => item.bookmark ? [item.bookmark.id] : []);
const isOwn = (item: FeedItem) => item.type === "own_save" || item.type === "pending";
function Home() {
  const { user } = useAuth();
  const { colors } = useWebTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const feed = useHomeFeed();
  const { controller, state: actionState } = useBookmarkActions(user?.id);
  const [commentsFor, setCommentsFor] = useState<FeedItem>();
  const [selection, setSelection] = useState<ActionSheet>();
  const [error, setError] = useState<string>();
  const fixture = useContext(HomeFeedFixtureContext);
  const owner = (__DEV__ && fixture?.owner) || user?.id;
  const record = useSyncExternalStore(homeRemovals.subscribe, () => homeRemovals.of(owner));
  const [clock, setNow] = useState(() => new Date());
  const now = __DEV__ && fixture?.now ? fixture.now : clock;
  const { drain, changeError, captures, revision } = useCaptures();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [saved, setSaved] = useState<ReadonlySet<string>>(() => new Set());
  const [likes, setLikes] = useState<Record<string, HomeLikeRecord>>({});
  const pendingLikes = useRef(new Set<string>());
  const strips = useRef(new Map<string, number>());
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

  const { pages } = feed.edition;
  const placed = useMemo(() => feed.loading ? [] : placeHome(feed.edition), [feed.edition, feed.loading]);
  const visible = useMemo(() => {
    const removals = new Map<string, { reach: RemovalReach }>(record);
    for (const item of [...feed.edition.pages.flat(), ...feed.edition.sections.flatMap(section => section.items)]) {
      if (!item.bookmark) continue;
      const pending = controller.pendingReach(item.bookmark);
      if (pending) removals.set(item.bookmark.id, { reach: pending });
      else if (!removals.has(item.bookmark.id) && isOwn(item) && removalReach(item.bookmark)) removals.set(item.bookmark.id, { reach: "story" });
    }
    return visibleBlocks(placed, removals);
    // actionState carries the writes that pendingReach reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, record, controller, actionState, feed.edition]);
  const rows = visible.flatMap(block => block.type === "row" ? [block.item] : []);
  const hasStory = rows.some(item => item.bookmark);
  const { refresh, loadMore } = feed;

  // A page can hold nothing new. The list would never ask again, because its length stays the same.
  const lastPage = pages.at(-1);
  const checkedPage = useRef<FeedItem[]>();
  useEffect(() => {
    if (!lastPage || checkedPage.current === lastPage) return;
    checkedPage.current = lastPage;
    if (feed.hasMore && !rows.some(item => lastPage.includes(item))) void loadMore();
  });
  // When the last story is removed, fetch once and keep the removed rows for Undo.
  const newestRemoval = Math.max(0, ...[...record.values()].map(entry => entry.sequence));
  const refilled = useRef(0);
  useEffect(() => {
    if (feed.loading || actionState.pendingRemoval || newestRemoval <= refilled.current) return;
    refilled.current = newestRemoval;
    if (hasStory) return;
    void refresh({ retainItems: true, accepts: () => homeRemovals.of(owner) === record });
  }, [feed.loading, actionState.pendingRemoval, newestRemoval, hasStory, refresh, record, owner]);
  // A finished capture waits for the next rebuild, unless there is no place to lose.
  const joinIfEmpty = useRef(() => {});
  joinIfEmpty.current = () => { if (!hasStory && !feed.loading) void refresh(); };
  const seenRevision = useRef(revision);
  useEffect(() => {
    if (seenRevision.current === revision) return;
    seenRevision.current = revision;
    joinIfEmpty.current();
  }, [revision]);
  const onCaptureCompleted = useCallback(() => joinIfEmpty.current(), []);

  const place = useHomeReturn(placed, visible);
  const actions = (item: FeedItem) => ({
    done: item.bookmark ? () => controller.done(item.bookmark!, true) : undefined,
    later: () => setSelection({ item, mode: "later" }),
    tonight: item.bookmark ? () => controller.later(item.bookmark!) : undefined,
    more: () => setSelection({ item, mode: "menu" }),
    save: () => controller.save(item),
  });
  const held = [...pages.flat(), ...feed.edition.sections.flatMap(section => section.items)];
  const saving = [...new Map(held.filter(isSaving).map(item => [homeKey(item), item])).values()].filter(item => item.bookmark && !record.has(item.bookmark.id));
  const finished = bookmarkIds(held.filter(item => !isSaving(item)));
  const hasCaptures = saving.length > 0 || !!captures?.some(capture => !capture.bookmark || capture.bookmark.processingStatus === "processing" || !finished.includes(capture.bookmark.id));
  const settling = feed.loading || actionState.pendingRemoval || feed.refreshing && !rows.length;
  const firstRun = !settling && !hasCaptures && !hasStory && !feed.error && feed.counts?.all === 0 && feed.counts.archived === 0;
  const hasStrips = !firstRun && (feed.offline || hasCaptures || feed.resume.length > 0);
  const pullToRefresh = () => { void drain().catch(() => {}).then(() => refresh()); };
  const heartFor = (item: FeedItem) => {
    const key = homeKey(item)!;
    const subject = item.bookmark ?? item.digest!;
    const read = subject.isLikedByCurrentUser === undefined ? { known: false as const, count: subject.likeCount ?? 0 } : { known: true as const, liked: subject.isLikedByCurrentUser, count: subject.likeCount ?? 0 };
    return resolveHeart(read, feed.readSeq[key], likes[key]);
  };
  const toggle = (key: string) => setExpanded(current => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next; });
  const like = async (item: FeedItem) => {
    const key = homeKey(item)!;
    const heart = heartFor(item);
    if (!user || !heart.known || heart.pending || feed.offline || pendingLikes.current.has(key)) return;
    const liked = !heart.liked;
    const base = { liked: heart.liked, count: heart.count };
    pendingLikes.current.add(key);
    setLikes(current => ({ ...current, [key]: { pending: { liked, count: Math.max(0, heart.count + (liked ? 1 : -1)) } } }));
    let reply: LikeResponse | undefined;
    try { reply = item.digest ? await MobileAPI.digestLike(item.digest.id, liked, user.id) : await MobileAPI.like(item.bookmark!.id, liked, user.id); }
    catch { reply = undefined; }
    if (!alive.current) return;
    pendingLikes.current.delete(key);
    const seq = nextReadingSequence();
    setLikes(current => ({ ...current, [key]: { confirmed: reply ? { liked: reply.isLikedByCurrentUser, count: reply.likeCount, seq } : { ...base, seq } } }));
    if (!reply) setError("Couldn't update that like.");
  };
  const renderBlock = ({ item: block }: { item: HomeBlock }) => {
    if (block.type === "shelf") return <HomeShelf block={block} now={now} offset={strips.current.get(block.key)} onOffset={x => strips.current.set(block.key, x)}
      onHeading={block.kind === "recent_saves" ? () => router.push("/library") : undefined}
      onOpen={card => { place.leave({ block: block.key, card: homeKey(card) }); router.push(fixture?.reader?.(card) ?? bookmarkRoute(card)); }} cardRef={card => place.cardRef(homeKey(card)!)} />;
    const { key } = block;
    const item = block.item.bookmark ? { ...block.item, bookmark: controller.view(block.item.bookmark) } : block.item;
    return <NativeFeedItem item={item} onComment={() => setCommentsFor(item)} actions={actions(item)} offline={feed.offline} onError={setError}
      saved={saved.has(key)} onSaved={() => setSaved(current => new Set(current).add(key))} openRef={place.cardRef(key)} onOpen={() => place.leave({ block: key })}
      heart={heartFor(item)} expanded={expanded.has(key)} onToggle={() => toggle(key)} onLike={() => { void like(item); }} />;
  };
  return <AppShell place="home">
    <HomeMeasure value={place.measure}>
      <FlatList {...place.listProps} data={visible} keyExtractor={block => block.key} renderItem={renderBlock}
        extraData={{ expanded, likes, saved, now, offline: feed.offline, changes: actionState.changes }}
        style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: firstRun ? 48 : 0, paddingBottom: 112, backgroundColor: colors.bg }}
        refreshControl={<RefreshControl refreshing={feed.refreshing && !feed.loading} onRefresh={pullToRefresh} tintColor={colors.accent} />}
        onEndReached={() => { if (!feed.error) void loadMore(); }} onEndReachedThreshold={0.5}
        ListHeaderComponent={firstRun ? <FirstSave /> : hasStrips ? <View style={{ gap: 28, paddingTop: 20, paddingBottom: 12 }}>
          {feed.offline ? <InlineNotice message="You're offline. These are the items already loaded. Nothing new arrives, and likes and saves wait until you're back." /> : null}
          {hasCaptures ? <CaptureStatus appearance="web" loadedIds={finished}
            pendingBookmarks={saving.map(item => nativeBookmark(item.bookmark!))}
            onCompleted={onCaptureCompleted} failedActions={bookmark => actions({ type: "own_save", bookmark })} /> : null}
          {feed.resume.length ? <ContinueReading items={feed.resume.slice(0, 3)} /> : null}
        </View> : null}
        ListFooterComponent={<View style={{ gap: 16, paddingTop: 24 }}>
          {settling || feed.more ? <HomeSkeleton /> : firstRun || feed.hasMore || feed.error ? null
            : rows.length ? <Copy role="meta" style={{ color: colors.fgTertiary }}>{"That's everything for now."}</Copy>
              : <CaughtUp pending={hasCaptures} />}
          {feed.error ? <InlineNotice message={feed.error} retry={() => { void feed.retry(); }} /> : null}
          {error ? <InlineNotice message={error} retry={() => setError(undefined)} /> : null}
        </View>} />
    </HomeMeasure>
    {commentsFor?.bookmark ? <HomeComments key={commentsFor.bookmark.id} item={commentsFor} offline={feed.offline} onClose={() => setCommentsFor(undefined)} /> : null}
    <FloatingNavigation counts={feed.counts ?? null} onHome={() => place.toTop(!reducedMotion)} />
    <CaptureFailureToast message={changeError} />
    <Toast message={actionState.toast?.message} undo={actionState.toast?.undo} close={controller.closeToast} />
    <BookmarkActionSheets selection={selection} accountId={user?.id} controller={controller} onChange={setSelection} onClose={() => setSelection(undefined)} />
  </AppShell>;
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
function InlineNotice({ message, retry }: { message: string; retry?: () => void }) {
  const { colors } = useWebTheme();
  return <View accessibilityRole="alert" style={{ padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle, gap: 8 }}><Copy>{message}</Copy>{retry ? <Action label="Retry" onPress={retry}>Retry</Action> : null}</View>;
}
function CaughtUp({ pending }: { pending: boolean }) {
  const { colors } = useWebTheme();
  return <View style={{ paddingHorizontal: 24, paddingVertical: 48, backgroundColor: colors.bgSubtle, borderRadius: radius.md, gap: 12, alignItems: "center" }}>
    <Inbox size={20} strokeWidth={1.7} color={colors.fgTertiary} />
    <View style={{ gap: 6 }}>
      <Copy role="title3" style={{ color: colors.fg, textAlign: "center" }}>{pending ? "Your link is being prepared." : "You're caught up for now."}</Copy>
      <Copy style={{ textAlign: "center" }}>{pending ? "Reading picks will appear when available." : "No more reading picks right now. Save a link to bring something new into your library."}</Copy>
    </View>
    {pending ? null : <FirstSave compact />}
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
