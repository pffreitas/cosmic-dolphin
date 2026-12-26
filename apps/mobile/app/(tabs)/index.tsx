import React, { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { FlatList, Platform, RefreshControl, StatusBar, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { FeedItem, LikeResponse } from "@cosmic-dolphin/api-client";
import { FileText, FolderTree, Inbox, Link2, WifiOff } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCaptures } from "@/contexts/CaptureContext";
import { useHomeFeed } from "@/hooks/useHomeFeed";
import { HomeMeasure, useHomeReturn } from "@/hooks/useHomeReturn";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useBookmarkActions, type StoryActions } from "@/lib/bookmark-actions";
import { homeRemovals, removalReach } from "@/lib/home-removals";
import { MobileAPI, nativeBookmark } from "@/lib/mobile-api";
import { bookmarkRoute } from "@/lib/bookmark-route";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { CaptureStatus } from "@/components/CaptureStatus";
import { BookmarkActionSheets, type ActionSheet } from "@/components/BookmarkActionSheets";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { Toast } from "@/components/ui/Toast";
import { GUTTER, ICON_STROKE, NAV_CLEARANCE, useTheme } from "@/components/ui/theme";
import { HomeComments } from "@/components/home/Comments";
import { FloatingNavigation } from "@/components/home/FloatingNavigation";
import { AppShell } from "@/components/AppShell";
import { NativeFeedItem } from "@/components/home/FeedItem";
import { HomeShelf } from "@/components/home/HomeShelf";
import { captureUrl, homeKey, resolveHeart, type HomeLikeRecord } from "@/components/home/data";
import { isSaving, placeHome, visibleBlocks, withResume, withoutResumed, type HomeBlock, type RemovalReach } from "@/components/home/placement";

/** Key every private field/request/confirmation by owner before the next paint. */
export default function HomeScreen() {
  const { user, ownerEpoch } = useAuth();
  return <Home key={`${user?.id ?? "signed-out"}:${ownerEpoch}`} />;
}
const bookmarkIds = (items: FeedItem[]) => items.flatMap(item => item.bookmark ? [item.bookmark.id] : []);
const isOwn = (item: FeedItem) => item.type === "own_save" || item.type === "pending";
function Home() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const feed = useHomeFeed();
  const { controller, state: actionState } = useBookmarkActions(user?.id);
  /** Counts from the conversations read here. The newer read wins, this one or the feed's. */
  const [talk, setTalk] = useState<Record<string, { count: number; seq: number }>>({});
  const [comments, setComments] = useState<{ item: FeedItem; open: boolean; anchor?: React.RefObject<View | null> }>();
  const [selection, setSelection] = useState<ActionSheet>();
  const [error, setError] = useState<string>();
  const fixture = useContext(HomeFeedFixtureContext);
  const owner = (__DEV__ && fixture?.owner) || user?.id;
  const record = useSyncExternalStore(homeRemovals.subscribe, () => homeRemovals.of(owner));
  const [clock, setNow] = useState(() => new Date());
  const now = __DEV__ && fixture?.now ? fixture.now : clock;
  const { drain, changeError, captures, revision } = useCaptures();
  useEffect(() => { if (changeError) setError(changeError); }, [changeError]);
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

  const { toast } = actionState;
  const { pages } = feed.edition;
  const placed = useMemo(() => feed.loading ? [] : withResume(placeHome(feed.edition), feed.resume), [feed.edition, feed.loading, feed.resume]);
  const visible = useMemo(() => {
    const removals = new Map<string, { reach: RemovalReach }>(record);
    for (const item of [...feed.edition.pages.flat(), ...feed.edition.sections.flatMap(section => section.items)]) {
      if (!item.bookmark) continue;
      const pending = controller.pendingReach(item.bookmark);
      if (pending) removals.set(item.bookmark.id, { reach: pending });
      else if (!removals.has(item.bookmark.id) && isOwn(item) && removalReach(item.bookmark)) removals.set(item.bookmark.id, { reach: "story" });
    }
    return withoutResumed(visibleBlocks(placed, removals));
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
  const actions = (item: FeedItem): StoryActions => ({
    done: item.bookmark ? () => controller.done(item.bookmark!, true) : undefined,
    later: () => setSelection({ item, mode: "later" }),
    tonight: item.bookmark ? () => controller.later(item.bookmark!) : undefined,
    more: anchor => setSelection({ item, mode: "menu", anchor }),
  });
  const held = [...pages.flat(), ...feed.edition.sections.flatMap(section => section.items)];
  const saving = [...new Map(held.filter(isSaving).map(item => [homeKey(item), item])).values()].filter(item => item.bookmark && !record.has(item.bookmark.id));
  const finished = bookmarkIds(held.filter(item => !isSaving(item)));
  const hasCaptures = saving.length > 0 || !!captures?.some(capture => !capture.bookmark || capture.bookmark.processingStatus === "processing" || !finished.includes(capture.bookmark.id));
  const settling = feed.loading || actionState.pendingRemoval || feed.refreshing && !rows.length;
  const firstRun = !settling && !hasCaptures && !hasStory && !feed.error && feed.counts?.all === 0 && feed.counts.archived === 0;
  const hasStrips = !firstRun && (feed.offline || hasCaptures);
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
      onOpen={card => { place.leave({ block: block.key, card: homeKey(card) }); router.push(fixture?.reader?.(card) ?? (block.progress?.has(card.bookmark!.id) ? `/reader/${card.bookmark!.id}` : bookmarkRoute(card))); }} cardRef={card => place.cardRef(homeKey(card)!)} />;
    const { key } = block;
    const bookmark = block.item.bookmark;
    const heard = talk[key]?.seq > (feed.readSeq[key] ?? 0) ? talk[key].count : undefined;
    const item = bookmark ? { ...block.item, bookmark: { ...controller.view(bookmark), commentCount: heard ?? bookmark.commentCount } } : block.item;
    return <NativeFeedItem item={item} onComment={anchor => setComments({ item, open: true, anchor })} actions={actions(item)} offline={feed.offline} onError={setError}
      saved={saved.has(key)} onSaved={() => setSaved(current => new Set(current).add(key))} openRef={place.cardRef(key)} onOpen={() => place.leave({ block: key })}
      heart={heartFor(item)} expanded={expanded.has(key)} onToggle={() => toggle(key)} onLike={() => { void like(item); }} />;
  };
  return <AppShell place="home">
    <HomeMeasure value={place.measure}>
      <FlatList {...place.listProps} data={visible} keyExtractor={block => block.key} renderItem={renderBlock}
        extraData={{ expanded, likes, saved, talk, now, offline: feed.offline, changes: actionState.changes }}
        style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: firstRun ? space.s7 : 0, paddingBottom: NAV_CLEARANCE, backgroundColor: colors.bg }}
        refreshControl={<RefreshControl refreshing={feed.refreshing && !feed.loading} onRefresh={pullToRefresh} tintColor={colors.accent} />}
        onEndReached={() => { if (!feed.error) void loadMore(); }} onEndReachedThreshold={0.5}
        ListHeaderComponent={firstRun ? <FirstSave /> : hasStrips ? <View style={{ gap: space.s3, paddingTop: 20, paddingBottom: space.s3 }}>
          {feed.offline ? <Notice icon={WifiOff}>You’re offline. These are the stories already loaded. You can like and save again when you’re back.</Notice> : null}
          {hasCaptures ? <CaptureStatus loadedIds={finished}
            pendingBookmarks={saving.map(item => nativeBookmark(item.bookmark!))}
            onCompleted={onCaptureCompleted} failedActions={bookmark => actions({ type: "own_save", bookmark })} /> : null}
        </View> : null}
        ListFooterComponent={<View style={{ gap: space.s4, paddingTop: space.s5 }}>
          {settling || feed.more ? <Skeleton /> : firstRun || feed.hasMore || feed.error ? null
            : rows.length ? <Copy role="meta" tone="tertiary">That’s everything for now.</Copy>
              : <CaughtUp pending={hasCaptures} />}
          {feed.error ? <Notice tone="error" action="Try again" onAction={() => { void feed.retry(); }}>{feed.error}</Notice> : null}
        </View>} />
    </HomeMeasure>
    <FloatingNavigation counts={feed.counts ?? null} onHome={() => place.toTop(!reducedMotion)} />
    <BookmarkActionSheets selection={selection} accountId={user?.id} controller={controller} onChange={setSelection} onClose={() => setSelection(undefined)} />
    {comments ? <HomeComments key={comments.item.bookmark!.id} item={comments.item} visible={comments.open} anchor={comments.anchor} offline={feed.offline} onCount={(count, seq) => setTalk(current => ({ ...current, [homeKey(comments.item)!]: { count, seq } }))} onClose={() => setComments(current => current && { ...current, open: false })} /> : null}
    {error ? <Toast message={error} tone="error" onClose={() => setError(undefined)} />
      : toast?.undo ? <Toast message={toast.message} action="Undo" onAction={toast.undo} onClose={controller.closeToast} />
        : <Toast message={toast?.message} tone={toast?.failed ? "error" : "success"} onClose={controller.closeToast} />}
  </AppShell>;
}
function CaughtUp({ pending }: { pending: boolean }) {
  if (pending) return <EmptyState icon={Inbox} title="Your link is being prepared." description="Reading picks will appear when it is ready." />;
  return <View>
    <EmptyState icon={Inbox} title="You’re caught up for now." description="No more reading picks right now. Save a link to bring something new into your library." />
    <SaveLink />
  </View>;
}

/** Paste a link and save it, without leaving Home. */
function SaveLink({ suggestions = [] }: { suggestions?: string[] }) {
  const { save } = useCaptures();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (saving) return;
    const normalized = captureUrl(url);
    if (!normalized) { setError("That doesn’t look like a link. It needs a domain, like example.com/article."); return; }
    setSaving(true);
    try { await save({ sourceUrl: normalized, captureSource: "save_sheet", capturePlatform: "unknown" }); setUrl(""); }
    catch { setError("Couldn’t save this link. Try again."); }
    finally { setSaving(false); }
  };
  const edit = (text: string) => { setUrl(text); setError(undefined); };
  return <View style={{ gap: space.s3 }}>
    <TextField label="Link to save" placeholder="https://" value={url} error={error} onChangeText={edit} onSubmitEditing={() => { void submit(); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" textContentType="URL" returnKeyType="go" />
    <Button variant="primary" loading={saving} onPress={() => { void submit(); }}>Save link</Button>
    {suggestions.length ? <View style={{ gap: space.s3, marginTop: space.s2 }}>
      <Copy role="meta" tone="tertiary">Try one of these</Copy>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s3 }}>
        {suggestions.map(source => <Button key={source} size="small" onPress={() => edit(`https://${source}`)}>{source}</Button>)}
      </View>
    </View> : null}
  </View>;
}

const SOURCES = ["every.to", "stratechery.com", "arxiv.org"];
const STEPS = [
  { Icon: Link2, title: "It lands in your library", body: "A row appears the moment you paste. You can read it before anything else happens." },
  { Icon: FileText, title: "Cosmic writes a brief", body: "A short summary and the points worth keeping, naming the page it came from." },
  { Icon: FolderTree, title: "It gets filed, and Home fills in", body: "Topics form as you save. Move anything and it stays where you put it." },
];

/** Home before anything is saved. */
function FirstSave() {
  const { colors } = useTheme();
  return <View style={{ gap: space.s7 }}>
    <View style={{ gap: space.s5 }}>
      <View style={{ gap: space.s3 }}>
        <Copy role="display">Save your first link.</Copy>
        <Copy role="body" tone="secondary">Paste a link and it is yours in a second. Cosmic summarises it, tags it and files it while you carry on. Home fills in as you save.</Copy>
      </View>
      <SaveLink suggestions={SOURCES} />
    </View>
    <View accessibilityLabel="What happens when you save" style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSubtle }}>
      {STEPS.map(({ Icon, title, body }, index) => <View key={title} style={{ flexDirection: "row", gap: space.s4, paddingHorizontal: 20, paddingVertical: space.s4, borderBottomWidth: index === STEPS.length - 1 ? 0 : 1, borderColor: colors.border }}>
        <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgPanel }}><Icon size={16} strokeWidth={ICON_STROKE} color={colors.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}><Copy strong>{`${index + 1}. ${title}`}</Copy><Copy role="meta" tone="secondary">{body}</Copy></View>
      </View>)}
    </View>
  </View>;
}
