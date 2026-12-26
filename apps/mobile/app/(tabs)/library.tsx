import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Archive, ArrowDownUp, BookmarkCheck, Circle, CircleCheck, Clock, Folder, Inbox, WifiOff } from "lucide-react-native";
import type { Collection } from "@cosmic-dolphin/api-client";
import { BookmarkCard } from "@/components/BookmarkCard";
import { CaptureStatus } from "@/components/CaptureStatus";
import { AppShell } from "@/components/AppShell";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast } from "@/components/ui/Toast";
import { GUTTER, NAV_CLEARANCE, useTheme } from "@/components/ui/theme";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useCaptures } from "@/contexts/CaptureContext";
import { Bookmark } from "@/lib/api";
import { MobileAPI } from "@/lib/mobile-api";
import { homeRemovals } from "@/lib/home-removals";
import { space } from "@/constants/theme";

const SHOW = [{ label: "All", value: "all" }, { label: "Unread", value: "unread" }, { label: "Read", value: "read" }] as const;
const SORT = { newest: "Newest first", oldest: "Oldest first" };
type Chosen = { bookmark: Bookmark; anchor: React.RefObject<View | null> };
type Message = { text: string; tone?: "error"; undo?: () => void };

export default function LibraryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    collectionId?: string;
    name?: string;
    scope?: "all" | "inbox" | "archive";
    readStatus?: "all" | "read" | "unread";
  }>();
  const filter = params.readStatus === "read" || params.readStatus === "unread" ? params.readStatus : "all";
  const setFilter = (readStatus: "all" | "read" | "unread") => router.setParams({ readStatus });
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [sorting, setSorting] = useState(false);
  const sortButton = useRef<View>(null);
  /** The save whose menu or topic list is open. */
  const [chosen, setChosen] = useState<Chosen>();
  const [step, setStep] = useState<"menu" | "move">();
  const [moveError, setMoveError] = useState(false);
  const [collections, setCollections] = useState<Collection[]>();
  const [collectionError, setCollectionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>();
  const { revision } = useCaptures();
  const data = useBookmarks({
    mode: "library",
    readStatus: filter,
    collectionId: params.collectionId,
    scope: params.scope || "all",
    sort,
  });
  const refreshRef = useRef(data.refresh);
  refreshRef.current = data.refresh;
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focused.current) void refreshRef.current();
      focused.current = true;
    }, []),
  );
  useEffect(() => {
    if (revision) void refreshRef.current();
  }, [revision]);
  /** Resolves to whether the change was saved, so each caller can say so in its own place. */
  const run = async (operation: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await operation();
      await refreshRef.current();
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  };
  const change = async (operation: () => Promise<unknown>, done?: Message) => {
    setMessage(undefined);
    setMessage(await run(operation) ? done : { text: "Change was not saved. Check your connection and try again.", tone: "error" });
  };
  const setArchived = async (id: string, isArchived: boolean) => {
    homeRemovals.follow(await MobileAPI.archive(id, isArchived));
  };
  const archive = (bookmark: Bookmark) => {
    const before = Boolean(bookmark.isArchived);
    void change(() => setArchived(bookmark.id, !before), {
      text: before ? "Save restored" : "Save archived",
      undo: () => void change(() => setArchived(bookmark.id, before)),
    });
  };
  const loadCollections = async () => {
    setCollectionError(false);
    try {
      setCollections(await MobileAPI.collections());
    } catch {
      setCollectionError(true);
    }
  };
  const move = async (collectionId?: string) => {
    if (!chosen) return;
    setMoveError(false);
    if (await run(() => MobileAPI.refile(chosen.bookmark.id, collectionId))) setStep(undefined);
    else setMoveError(true);
  };
  const scope = params.scope || "all";
  const name = params.name || (scope === "archive" ? "Archive" : scope === "inbox" ? "Inbox" : "All saves");
  const read = Boolean(chosen?.bookmark.isRead ?? chosen?.bookmark.readAt);
  const topicId = chosen?.bookmark.collectionPath?.at(-1)?.id;
  const saveLink = { action: "Save a link", onAction: () => router.push("/save") };
  const empty = filter === "unread"
    ? <EmptyState icon={CircleCheck} title={`Nothing unread in ${name}`} description="Saves you have not read show here." action="Show all" actionVariant="secondary" onAction={() => setFilter("all")} />
    : filter === "read"
      ? <EmptyState icon={Clock} title={`Nothing read yet in ${name}`} description="Mark a save as read and it shows here." action="Show all" actionVariant="secondary" onAction={() => setFilter("all")} />
      : params.collectionId
        ? <EmptyState icon={Folder} title={`No saves in ${name} yet`} description="Move a save into this topic, or save a new link." {...saveLink} />
        : scope === "archive"
          ? <EmptyState icon={Archive} title="Nothing archived" description="Archived saves wait here, and you can restore them." />
          : scope === "inbox"
            ? <EmptyState icon={Inbox} title="Nothing in your Inbox" description="Saves without a topic wait here." {...saveLink} />
            : <EmptyState icon={BookmarkCheck} title="Your library starts here" description="Save a link from any app with Share, or paste one now." {...saveLink} />;
  return (
    <AppShell place="library" contained>
      <FlatList
        data={data.bookmarks}
        keyExtractor={(bookmark) => bookmark.id}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}
        refreshControl={<RefreshControl refreshing={data.isLoading && data.bookmarks.length > 0} onRefresh={data.refresh} tintColor={colors.accent} />}
        onEndReached={() => { if (data.hasMore) void data.loadMore(); }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={{ gap: space.s4 }}>
            <PageHeader title={name} description="Your private archive." />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s3 }}>
              <Button size="small" icon={Folder} onPress={() => router.push("/collections")}>Topics</Button>
              <Button ref={sortButton} size="small" icon={ArrowDownUp} hint="Changes the order" onPress={() => setSorting(true)}>{SORT[sort]}</Button>
            </View>
            <Segmented label="Show" options={SHOW} value={filter} onChange={setFilter} />
            <CaptureStatus loadedIds={data.bookmarks.map((bookmark) => bookmark.id)} />
            {data.isOffline ? <Notice icon={WifiOff}>You’re offline. Previously saved links are shown.</Notice> : null}
            {data.error ? <Notice tone="error" action="Try again" onAction={data.refresh}>{data.error}</Notice> : null}
            {data.isLoading && !data.bookmarks.length ? <Skeleton count={4} /> : null}
          </View>
        }
        renderItem={({ item }) => <BookmarkCard bookmark={item} showReadStatus onPress={(bookmark) => router.push(`/bookmark/${bookmark.id}`)}
          onActions={(bookmark, anchor) => { setChosen({ bookmark, anchor }); setStep("menu"); }} />}
        ListEmptyComponent={!data.isLoading && !data.error ? empty : null}
        ListFooterComponent={data.isLoadingMore ? <Skeleton count={2} /> : null}
      />
      <ActionMenu title="Sort saves" message={`Now ${sort} first`} visible={sorting} anchor={sortButton} onClose={() => setSorting(false)}
        options={(["newest", "oldest"] as const).map((value) => ({ label: SORT[value], selected: sort === value, onPress: () => setSort(value) }))} />
      <ActionMenu title="Save actions" message={chosen?.bookmark.title} visible={step === "menu"} anchor={chosen?.anchor} onClose={() => setStep(undefined)}
        options={chosen ? [
          { label: "Move to topic…", icon: Folder, disabled: busy, onPress: () => { setMoveError(false); setStep("move"); void loadCollections(); } },
          { label: read ? "Mark unread" : "Mark as read", icon: read ? Circle : CircleCheck, disabled: busy, onPress: () => void change(() => data.toggleRead(chosen.bookmark)) },
          { label: chosen.bookmark.isArchived ? "Restore save" : "Archive save", icon: Archive, disabled: busy, onPress: () => archive(chosen.bookmark) },
        ] : []} />
      <Sheet title="Move to topic" visible={step === "move"} busy={busy} anchor={chosen?.anchor} onClose={() => setStep(undefined)}>
        <Copy tone="secondary">Your placement stays. Cosmic won’t move this save again.</Copy>
        {moveError ? <Notice tone="error">Change was not saved. Check your connection and try again.</Notice> : null}
        {collectionError ? <Notice tone="error" action="Try again" onAction={loadCollections}>Topics could not be loaded.</Notice> : null}
        <View>
          <ListRow title="Inbox" icon={Inbox} selected={!topicId} disabled={busy} onPress={() => void move()} />
          {collections?.map((collection, index) => <ListRow key={collection.id} icon={Folder} indent={Boolean(collection.parentId)} selected={topicId === collection.id} disabled={busy} last={index === collections.length - 1}
            title={collection.parentId ? `${collections.find((parent) => parent.id === collection.parentId)?.name || "Topic"} / ${collection.name}` : collection.name} onPress={() => void move(collection.id)} />)}
        </View>
        {!collections && !collectionError ? <Skeleton kind="rows" count={3} /> : null}
      </Sheet>
      {message?.undo
        ? <Toast message={message.text} action="Undo" onAction={message.undo} onClose={() => setMessage(undefined)} />
        : <Toast message={message?.text} tone={message?.tone} onClose={() => setMessage(undefined)} />}
    </AppShell>
  );
}
