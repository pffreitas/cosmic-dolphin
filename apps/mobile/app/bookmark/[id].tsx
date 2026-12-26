import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Share, View } from "react-native";
import type {
  Bookmark as ContractBookmark,
  BookmarkContent,
  BookmarkProcessingEvent,
  TodayPicksResponse,
} from "@cosmic-dolphin/api-client";
import { useLocalSearchParams, useRouter } from "expo-router";

import { MobileAPI } from "@/lib/mobile-api";
import { Bookmark, BookmarksAPI } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import {
  cacheBookmarksInBackground,
  getCachedBookmark,
  removeCachedBookmark,
} from "@/lib/bookmark-cache";
import { useBookmarkActions } from "@/lib/bookmark-actions";
import { homeRemovals } from "@/lib/home-removals";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { BookmarkFailure } from "@/components/BookmarkFailure";
import { PendingPhases } from "@/components/PendingPhases";
import {
  BookmarkActionSheets,
  type ActionSheet,
} from "@/components/BookmarkActionSheets";
import { ReadingTools } from "@/components/ReadingTools";
import { ActionMenu, type MenuOption } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { confirm } from "@/components/ui/confirm";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tag } from "@/components/ui/Tag";
import { Toast } from "@/components/ui/Toast";
import { GUTTER, ICON_STROKE, NAV_CLEARANCE, useTheme } from "@/components/ui/theme";
import { BriefFrame, CosmicBrief } from "@/components/web-bookmark/Brief";
import { DetailComments } from "@/components/web-bookmark/Comments";
import { DetailFrame } from "@/components/web-bookmark/Frame";
import { DetailProvenance } from "@/components/web-bookmark/Provenance";
import { DetailReader, SavedText } from "@/components/web-bookmark/Reader";
import { ReaderImage } from "@/components/web-bookmark/ReaderImage";
import { ARTICLE_TEXT, NoteSheet, PasteSheet, ShareSheet, SummarySheet, TextSizeSheet } from "@/components/web-bookmark/Sheets";
import { relativeTime, socialCount } from "@/components/web-home/data";
import { getErrorStatus, isAuthError } from "@/lib/api-errors";
import { openOriginal, ORIGINAL_NOT_OPENED } from "@/lib/open-original";
import { READING_SIZE } from "@/lib/reading-size";
import { radius, space } from "@/constants/theme";
import {
  ALargeSmall,
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookOpen,
  ChevronRight,
  Clock,
  Ellipsis,
  ExternalLink,
  EyeOff,
  Folder,
  Heart,
  Lock,
  MessageCircle,
  PencilLine,
  RotateCw,
  Share as ShareIcon,
  Trash2,
} from "lucide-react-native";

function readingBookmark(value: Bookmark): ContractBookmark {
  return {
    ...value,
    createdAt: new Date(value.createdAt),
    updatedAt: new Date(value.updatedAt),
    readAt: value.readAt ? new Date(value.readAt) : undefined,
    laterUntil: value.laterUntil
      ? new Date(value.laterUntil)
      : value.laterUntil,
    captureQueuedAt: value.captureQueuedAt
      ? new Date(value.captureQueuedAt)
      : value.captureQueuedAt,
  } as ContractBookmark;
}

function extractDomain(url: string): string {
  try {
    const domain = new URL(url).hostname.replace("www.", "");
    return domain;
  } catch {
    return "";
  }
}

type LoadFailure = "missing" | "signed-out" | "unreachable";
const FAILURES: Record<LoadFailure, { title: string; description: string; action: string }> = {
  missing: { title: "This save isn't here", description: "It may be deleted, or no longer public.", action: "Go to Library" },
  "signed-out": { title: "Sign in to read this save", description: "Your saves are kept in your account.", action: "Sign in" },
  unreachable: { title: "This save couldn't load", description: "Check your connection and try again.", action: "Try again" },
};

export default function BookmarkDetailScreen() {
  const { user } = useAuth();
  const { id, slug } = useLocalSearchParams<{ id: string; slug?: string }>();
  // Reset private drafts synchronously at the route/account boundary.
  return (
    <BookmarkDetailController
      key={`${user?.id ?? ""}:${id}:${slug ?? "owner"}`}
    />
  );
}
function BookmarkDetailController() {
  const {
    id,
    slug,
    mode: requestedMode,
    paste: requestedPaste,
    retry: requestedRetry,
  } = useLocalSearchParams<{
    id: string;
    slug?: string;
    mode?: string;
    paste?: string;
    retry?: string;
  }>();
  const router = useRouter();
  const { user, requireSignIn } = useAuth();
  const { colors } = useTheme();
  const still = useReducedMotion();
  const readingSize = READING_SIZE[usePreferences().readingSize];

  const pageIdentity = useRef("");
  pageIdentity.current = `${user?.id ?? ""}:${id}:${slug ?? "owner"}`;
  const bookmarkRequest = useRef(0);
  const cancelBookmarkRequest = useCallback(() => {
    bookmarkRequest.current++;
  }, []);

  const [moreOpen, setMoreOpen] = useState(false);
  const more = useRef<View>(null);
  const shareButton = useRef<View>(null);
  const [textSizeOpen, setTextSizeOpen] = useState(false);
  /** Marked as read on this visit, so the page says what to read next. */
  const [finished, setFinished] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteError, setPasteError] = useState(false);
  const recoveryHandled = useRef("");
  const [retryBusy, setRetryBusy] = useState(false);
  const pasteRequest = useRef(0);
  const pasteAbort = useRef<AbortController>();
  const cancelRecovery = useCallback(() => {
    ++pasteRequest.current;
    pasteAbort.current?.abort();
  }, []);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const detailMutationAbort = useRef<AbortController>();
  useEffect(() => () => detailMutationAbort.current?.abort(), []);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [selection, setSelection] = useState<ActionSheet>();
  const [storedBookmark, setBookmark] = useState<Bookmark | null>(null);
  const [loadedIdentity, setLoadedIdentity] = useState("");
  const { controller, state: actionState } = useBookmarkActions(user?.id);
  const viewed =
    storedBookmark && loadedIdentity === pageIdentity.current
      ? controller.view(readingBookmark(storedBookmark))
      : undefined;
  const bookmark = viewed
    ? {
        ...storedBookmark!,
        ...viewed,
        createdAt: viewed.createdAt.toISOString(),
        updatedAt: viewed.updatedAt.toISOString(),
        readAt: viewed.readAt?.toISOString(),
        laterUntil: viewed.laterUntil?.toISOString(),
      }
    : null;
  const bookmarkRef = useRef(bookmark);
  bookmarkRef.current = bookmark;
  const [picks, setPicks] = useState<TodayPicksResponse>();
  useEffect(() => {
    let active = true;
    const sequence = nextReadingSequence();
    void MobileAPI.picks()
      .then((value) => {
        if (!active) return;
        controller.synchronize(
          value.items.map((pick) => pick.bookmark),
          sequence,
        );
        setPicks(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [controller]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<LoadFailure>();
  const [mode, setMode] = useState("article");
  useEffect(() => {
    setMode(
      requestedMode === "read" || requestedMode === "original"
        ? requestedMode
        : "article",
    );
  }, [id, requestedMode]);
  const [events, setEvents] = useState<BookmarkProcessingEvent[]>([]);
  const [content, setContent] = useState<BookmarkContent>();
  const [contentOffline, setContentOffline] = useState(false);
  const [contentLoading, setContentLoading] = useState(false);
  const reading = useReadingProgress(
    id,
    bookmark?.userId === user?.id ? user?.id : undefined,
    (mode === "read" && !!content?.blocks.length) ||
      (mode === "article" && !!bookmark?.cosmicSummary),
  );
  const contentBookmarkId = bookmark?.id;
  const contentOwnerId = bookmark?.userId;
  const contentPrivate = bookmark?.isPrivateLink;
  const contentProcessing = bookmark?.processingStatus;
  useEffect(() => {
    let active = true;
    setContent(undefined);
    setContentOffline(false);
    setContentLoading(false);
    if (contentOwnerId === user?.id && contentBookmarkId && !contentPrivate) {
      setContentLoading(true);
      void MobileAPI.content(contentBookmarkId, undefined, user?.id)
        .then((value) => {
          if (active) setContent(value);
        })
        .catch((error) => {
          if (active) setContentOffline(!error?.response?.status);
        })
        .finally(() => {
          if (active) setContentLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [
    contentBookmarkId,
    contentOwnerId,
    contentPrivate,
    contentProcessing,
    user?.id,
  ]);

  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [isLikeLoading, setIsLikeLoading] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState<"publish" | "unpublish">();
  const [shareError, setShareError] = useState<string>();
  const [commentCount, setCommentCount] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setNoteOpen(false);
    setNoteDraft("");
    setSelection(undefined);
    cancelRecovery();
    setPasteOpen(false);
    setPasteText("");
    setPasteBusy(false);
    setPasteError(false);
    setRetryBusy(false);
    return cancelRecovery;
  }, [id, slug, user?.id, cancelRecovery]);

  const applyBookmark = useCallback(
    (data: Bookmark) => {
      const identity = `${user?.id ?? ""}:${id}:${slug ?? "owner"}`;
      if (identity !== pageIdentity.current || data.id !== id) return;
      setLoadedIdentity(identity);
      setBookmark(data);
      setIsLiked(data.isLikedByCurrentUser ?? false);
      setLikeCount(data.likeCount ?? 0);
      setCommentCount(data.commentCount ?? 0);
      setIsShared(data.isPublic ?? false);
    },
    [id, slug, user?.id],
  );

  const fetchBookmark = useCallback(
    async (bookmarkId: string) => {
      setIsLoading(true);
      setError(undefined);

      const sequence = nextReadingSequence();
      const request = ++bookmarkRequest.current;
      const identity = `${user?.id ?? ""}:${bookmarkId}:${slug ?? "owner"}`;
      const isCurrent = () =>
        request === bookmarkRequest.current &&
        identity === pageIdentity.current;
      try {
        const data =
          slug === undefined
            ? await MobileAPI.bookmark(bookmarkId, user?.id)
            : await MobileAPI.sharedBookmark(slug);
        if (!isCurrent()) return;
        if (data) {
          controller.synchronize([readingBookmark(data)], sequence);
          applyBookmark(data);
          if (slug === undefined) cacheBookmarksInBackground(user?.id, [data]);
        } else {
          if (slug === undefined && user?.id) {
            await removeCachedBookmark(user.id, bookmarkId);
          }
          setError("missing");
        }
      } catch (err) {
        if (!isCurrent()) return;
        const owned = slug === undefined ? user?.id : undefined;
        if (getErrorStatus(err) === 404) {
          if (owned) await removeCachedBookmark(owned, bookmarkId);
          if (isCurrent()) setError("missing");
          return;
        }
        if (isAuthError(err)) {
          setError(getErrorStatus(err) === 403 ? "missing" : "signed-out");
          return;
        }
        const cachedBookmark = owned && await getCachedBookmark(owned, bookmarkId);
        if (!isCurrent()) return;
        if (cachedBookmark) applyBookmark(cachedBookmark);
        else setError("unreachable");
      } finally {
        if (isCurrent()) {
          setLoadedIdentity(identity);
          setIsLoading(false);
        }
      }
    },
    [applyBookmark, slug, user?.id, controller],
  );

  useEffect(() => {
    if (id) {
      void fetchBookmark(id);
    }
    return cancelBookmarkRequest;
  }, [fetchBookmark, id, cancelBookmarkRequest]);

  const processingId = bookmark?.id;
  const processingStatus = bookmark?.processingStatus;
  useEffect(() => {
    if (
      slug !== undefined ||
      !processingId ||
      !["idle", "processing"].includes(processingStatus || "")
    )
      return;
    let active = true;
    const load = async () => {
      const sequence = nextReadingSequence();
      try {
        const timeline = await MobileAPI.processingTimeline(
          processingId,
          undefined,
          user?.id,
        );
        if (active) {
          controller.synchronize(
            [readingBookmark(timeline.bookmark)],
            sequence,
          );
          setEvents(timeline.events);
          applyBookmark(timeline.bookmark);
          cacheBookmarksInBackground(user?.id, [timeline.bookmark]);
        }
      } catch {
        /* Keep the saved link and reported phases usable on failure. */
      }
    };
    setEvents([]);
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [
    processingId,
    processingStatus,
    applyBookmark,
    slug,
    user?.id,
    controller,
  ]);

  const openPage = (url: string) => {
    void openOriginal(url).then((opened) => {
      if (!opened && alive.current) controller.fail(ORIGINAL_NOT_OPENED);
    });
  };
  const handleOpenUrl = () => {
    if (bookmark?.sourceUrl) openPage(bookmark.sourceUrl);
  };

  const submitPaste = async () => {
    if (
      !bookmark ||
      bookmark.userId !== user?.id ||
      bookmark.isPrivateLink ||
      pasteBusy ||
      pasteText.length < ARTICLE_TEXT.least ||
      pasteText.length > ARTICLE_TEXT.most
    )
      return;
    const identity = pageIdentity.current;
    const request = ++pasteRequest.current;
    const abort = new AbortController();
    pasteAbort.current = abort;
    const current = () =>
      identity === pageIdentity.current &&
      request === pasteRequest.current &&
      !abort.signal.aborted;
    cancelBookmarkRequest();
    const sequence = nextReadingSequence();
    setPasteBusy(true);
    setPasteError(false);
    try {
      const result = await MobileAPI.pasteContent(
        bookmark.id,
        pasteText,
        abort.signal,
        user.id,
      );
      if (!current()) return;
      controller.synchronize([readingBookmark(result.bookmark)], sequence);
      applyBookmark(result.bookmark);
      setMode("article");
      setPasteOpen(false);
      setPasteText("");
    } catch {
      if (current()) setPasteError(true);
    } finally {
      if (current()) setPasteBusy(false);
    }
  };

  const retryProcessing = useCallback(async () => {
    const bookmark = bookmarkRef.current;
    if (!bookmark || bookmark.userId !== user?.id || retryBusy) return;
    const identity = pageIdentity.current;
    const request = ++pasteRequest.current;
    const abort = new AbortController();
    pasteAbort.current = abort;
    const current = () =>
      identity === pageIdentity.current &&
      request === pasteRequest.current &&
      !abort.signal.aborted;
    cancelBookmarkRequest();
    const sequence = nextReadingSequence();
    setRetryBusy(true);
    try {
      const result = await MobileAPI.retry(bookmark.id, user.id, abort.signal);
      if (!current()) return;
      controller.synchronize([readingBookmark(result.bookmark)], sequence);
      applyBookmark(result.bookmark);
      setMode("article");
    } catch {
      if (current()) controller.fail("Couldn't start a new brief. Check your connection and try again.");
    } finally {
      if (current()) setRetryBusy(false);
    }
  }, [user?.id, retryBusy, controller, applyBookmark, cancelBookmarkRequest]);
  const recoveryOwner = bookmark?.userId,
    recoveryStatus = bookmark?.processingStatus,
    recoveryCode = bookmark?.processingFailureCode,
    recoveryPrivate = bookmark?.isPrivateLink;
  useEffect(() => {
    if (recoveryOwner !== user?.id || recoveryStatus !== "failed") return;
    const intent = `${pageIdentity.current}:${requestedPaste || ""}:${requestedRetry || ""}`;
    if (recoveryHandled.current === intent) return;
    recoveryHandled.current = intent;
    if (
      requestedPaste === "1" &&
      !recoveryPrivate &&
      recoveryCode &&
      recoveryCode !== "provider"
    )
      setPasteOpen(true);
    if (requestedRetry === "1") void retryProcessing();
  }, [
    recoveryOwner,
    recoveryStatus,
    recoveryCode,
    recoveryPrivate,
    user?.id,
    requestedPaste,
    requestedRetry,
    retryProcessing,
  ]);

  const saveSummary = async () => {
    const current = bookmarkRef.current;
    if (
      !current ||
      current.userId !== user?.id ||
      !current.isPrivateLink ||
      summaryBusy
    )
      return;
    const abort = new AbortController();
    detailMutationAbort.current = abort;
    const sequence = nextReadingSequence();
    setSummaryBusy(true);
    setSummaryError("");
    try {
      const result = await MobileAPI.update(
        current.id,
        { cosmicSummary: summaryDraft },
        abort.signal,
        user.id,
      );
      if (!alive.current || abort.signal.aborted) return;
      controller.synchronize([readingBookmark(result)], sequence);
      applyBookmark(result);
      setSummaryOpen(false);
    } catch {
      if (alive.current && !abort.signal.aborted)
        setSummaryError("Couldn't save that summary. Try again.");
    } finally {
      if (alive.current) setSummaryBusy(false);
    }
  };
  const deleteBookmark = async () => {
    const agreed = await confirm({
      title: "Delete this save?",
      message: "Its highlights, comments and likes go permanently. “Not for me” archives it instead, so you can still find it.",
      action: "Delete",
      danger: true,
    });
    if (!agreed || !alive.current) return;
    const current = bookmarkRef.current;
    if (!current || current.userId !== user?.id || deleting) return;
    const abort = new AbortController();
    detailMutationAbort.current = abort;
    setDeleting(true);
    try {
      await MobileAPI.remove(current.id, user.id, abort.signal);
      homeRemovals.record(user.id, current.id, "everywhere");
      if (alive.current && !abort.signal.aborted) {
        controller.navigationAway();
        router.replace("/library");
      }
    } catch {
      if (alive.current && !abort.signal.aborted)
        controller.fail("Couldn't delete this save. Check your connection and try again.");
    } finally {
      if (alive.current) setDeleting(false);
    }
  };

  const handleLikeToggle = async () => {
    if (!bookmark || isLikeLoading) return;

    const previousIsLiked = isLiked;
    const previousLikeCount = likeCount;

    setIsLiked(!isLiked);
    setLikeCount(isLiked ? Math.max(likeCount - 1, 0) : likeCount + 1);
    setIsLikeLoading(true);

    try {
      const result = isLiked
        ? await BookmarksAPI.unlike(bookmark.id, user?.id)
        : await BookmarksAPI.like(bookmark.id, user?.id);

      if (!alive.current) return;
      setLikeCount(result.likeCount);
      setIsLiked(result.isLikedByCurrentUser);
    } catch {
      if (!alive.current) return;
      setIsLiked(previousIsLiked);
      setLikeCount(previousLikeCount);
      controller.fail("Couldn't change your like. Check your connection and try again.");
    } finally {
      if (alive.current) setIsLikeLoading(false);
    }
  };

  const publishBookmark = async () => {
    if (!bookmark || shareBusy) return;
    setShareBusy("publish");
    setShareError(undefined);
    try {
      const result = await BookmarksAPI.share(bookmark.id, user?.id);
      if (!alive.current) return;
      setIsShared(result.isPublic);
      setShareUrl(result.shareUrl);
    } catch {
      if (alive.current) setShareError("Couldn't get a public link. Check your connection and try again.");
    } finally {
      if (alive.current) setShareBusy(undefined);
    }
  };

  const handleUnshare = async () => {
    if (!bookmark || shareBusy) return;
    setShareBusy("unpublish");
    setShareError(undefined);
    try {
      const result = await BookmarksAPI.unshare(bookmark.id, user?.id);
      if (!alive.current) return;
      setIsShared(result.isPublic);
      setShareUrl("");
    } catch {
      if (alive.current) setShareError("This save is still public. Check your connection and try again.");
    } finally {
      if (alive.current) setShareBusy(undefined);
    }
  };

  const { error: progressError } = reading;
  useEffect(() => {
    if (progressError) controller.fail(progressError);
  }, [progressError, controller]);

  if (isLoading || loadedIdentity !== pageIdentity.current)
    return (
      <DetailFrame>
        <View style={{ gap: space.s6, padding: GUTTER, paddingTop: space.s5 }}>
          <Skeleton count={1} />
          <Skeleton kind="text" count={6} />
        </View>
      </DetailFrame>
    );
  if (error || !bookmark) {
    const { action, ...message } = FAILURES[error ?? "missing"];
    const act = () => {
      if (error === "unreachable") void fetchBookmark(id);
      else if (error === "signed-out") {
        requireSignIn();
        router.replace("/(auth)/sign-in");
      } else router.replace("/library");
    };
    return (
      <DetailFrame>
        <View style={{ padding: GUTTER }}>
          <EmptyState {...message} action={action} onAction={act} />
        </View>
      </DetailFrame>
    );
  }
  const siteName = extractDomain(bookmark.sourceUrl);
  const ownsBookmark = bookmark.userId === user?.id;
  const processing =
    bookmark.processingStatus === "processing" ||
    bookmark.processingStatus === "idle";
  const failedPage =
    ownsBookmark &&
    bookmark.processingStatus === "failed" &&
    !bookmark.isPrivateLink;
  const visiblePicks = (picks?.items ?? [])
    .filter((pick) =>
      controller.isVisible({ type: "own_save", bookmark: pick.bookmark }),
    )
    .sort((a, b) => a.position - b.position);
  const isPick = visiblePicks.some((pick) => pick.bookmark.id === bookmark.id);
  const doneCount = visiblePicks.filter(
    (pick) => controller.view(pick.bookmark).readAt,
  ).length;
  const nextPick = visiblePicks.find(
    (pick) =>
      pick.bookmark.id !== bookmark.id &&
      !controller.view(pick.bookmark).readAt,
  );
  const done = !!viewed?.readAt;
  const selectAction = (mode: ActionSheet["mode"]) => {
    if (viewed)
      setSelection({ mode, item: { type: "own_save", bookmark: viewed }, anchor: more });
  };
  const openMenu = () => setMoreOpen(true);
  const share = () => {
    if (!ownsBookmark) {
      void Share.share({ message: bookmark.sourceUrl, url: bookmark.sourceUrl }).catch(() => {});
      return;
    }
    setShareError(undefined);
    setShareOpen(true);
  };
  const editNote = () => {
    setNoteDraft(bookmark.userNote ?? "");
    setNoteOpen(true);
  };
  const editSummary = () => {
    setSummaryDraft(bookmark.cosmicSummary ?? "");
    setSummaryError("");
    setSummaryOpen(true);
  };
  const markRead = () => {
    if (!viewed) return;
    setFinished(!done);
    controller.done(viewed, !done);
  };
  const saveHere = () => {
    setSaving(true);
    void MobileAPI.saveRecommendation(bookmark.id, user?.id)
      .then((saved) => {
        if (alive.current) router.replace(`/bookmark/${saved.id}`);
      })
      .catch(() => {
        if (alive.current) controller.fail("Couldn't save this link. Check your connection and try again.");
      })
      .finally(() => {
        if (alive.current) setSaving(false);
      });
  };
  const brief = bookmark.cosmicBriefSummary;
  const points = bookmark.cosmicKeyPoints ?? [];
  const readingTime = bookmark.metadata?.readingTime;
  const favicon = bookmark.metadata?.openGraph?.favicon;
  const credit = bookmark.metadata?.openGraph?.articleAuthor || bookmark.metadata?.openGraph?.siteName;
  const briefShown = !!brief || points.length > 0;
  const menu: MenuOption[] = [
    { label: bookmark.userNote ? "Edit note" : "Add a note", icon: PencilLine, onPress: editNote },
    { label: "Later…", icon: Clock, onPress: () => selectAction("later") },
    { label: "Move to topic…", icon: Folder, onPress: () => selectAction("move") },
    mode === "article"
      ? { label: "Read saved text", icon: BookOpen, onPress: () => setMode("read") }
      : { label: "Back to article", icon: ArrowLeft, onPress: () => setMode("article") },
    { label: "Text size…", icon: ALargeSmall, onPress: () => setTextSizeOpen(true) },
    // The brief has its own button, and a page that failed offers its own way on.
    ...(briefShown || processing || failedPage || bookmark.isPrivateLink ? [] : [{ label: "Write the brief again", icon: RotateCw, onPress: () => void retryProcessing() }]),
    { label: "Not for me", icon: EyeOff, onPress: () => { if (viewed) controller.reject({ type: "own_save", bookmark: viewed }); } },
    { label: "Delete…", icon: Trash2, danger: true, onPress: () => void deleteBookmark() },
  ];
  const toast = actionState.toast;

  const savedText = () => (
    <View style={{ gap: space.s5 }}>
      <View style={{ gap: space.s1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s2 }}>
          <View style={{ flex: 1, alignItems: "flex-start" }}>
            <Button size="small" variant="ghost" icon={ArrowLeft} style={{ marginLeft: -10 }} onPress={() => setMode("article")}>Back to article</Button>
          </View>
          <ReadingTools
            key={bookmark.id}
            id={bookmark.id}
            userId={ownsBookmark ? user?.id : undefined}
            body={content?.blocks.map((block) => block.text).join("\n\n") ?? ""}
            onTextSize={() => setTextSizeOpen(true)}
          />
        </View>
        <Copy role="meta" tone="secondary">Saved full text</Copy>
      </View>
      {contentLoading ? (
        <View accessibilityLabel="Loading full text"><Skeleton kind="text" count={8} /></View>
      ) : content?.blocks.length ? (
        <>
          {content.truncated ? (
            <Notice action="Open original" onAction={handleOpenUrl}>Showing the opening part of this article. Open the original for the complete text.</Notice>
          ) : null}
          <SavedText blocks={content.blocks} size={readingSize} />
        </>
      ) : (
        <Notice action="Open original" onAction={handleOpenUrl}>
          {contentOffline ? "Connect to load the full text." : "Full text isn't available for this save."}
        </Notice>
      )}
    </View>
  );

  const privateLink = () => (
    <View style={{ flexDirection: "row", gap: space.s3, padding: space.s3, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle }}>
      <Lock size={16} strokeWidth={ICON_STROKE} color={colors.warning} style={{ marginTop: 3 }} />
      <View style={{ flex: 1, gap: space.s2 }}>
        <Copy tone="secondary"><Copy strong>Private link.</Copy>{" Cosmic couldn't read this page, so there is no brief. Your own words about it are worth more than one anyway."}</Copy>
        {brief ? <>
          <Copy selectable>{brief}</Copy>
          <Copy role="meta" tone="secondary">From your description; no article text was fetched.</Copy>
        </> : null}
        {ownsBookmark ? (
          <Button size="small" icon={PencilLine} style={{ alignSelf: "flex-start", marginTop: space.s1 }} onPress={editSummary}>
            {bookmark.cosmicSummary ? "Edit your summary" : "Write your own"}
          </Button>
        ) : null}
      </View>
    </View>
  );

  const article = () => (
    <>
      {bookmark.isPrivateLink ? privateLink() : processing && !brief ? (
        <BriefFrame label="Reading the page">
          <Copy tone="secondary">{content?.source === "pasted" ? "Cosmic is reading the text you pasted" : "Cosmic is reading it. You can keep browsing while the brief is prepared."}</Copy>
          <PendingPhases events={events} />
        </BriefFrame>
      ) : briefShown ? (
        <CosmicBrief summary={brief} points={points} readingTime={readingTime} site={siteName} favicon={favicon}
          source={content?.source === "pasted" ? "summarised from the text you pasted" : "summarised from the full article"}
          busy={retryBusy} onRegenerate={ownsBookmark ? () => void retryProcessing() : undefined} />
      ) : (
        <Copy tone="secondary">No brief is available yet. You can still open the original.</Copy>
      )}
      {bookmark.cosmicSummary ? (
        <View style={{ marginTop: space.s4, gap: space.s5 }}>
          <DetailReader body={bookmark.cosmicSummary} size={readingSize} onLink={openPage} />
          {bookmark.cosmicImages?.map((image) => <ReaderImage key={image.url} image={image} />)}
          {bookmark.cosmicTags?.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {bookmark.cosmicTags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
            </View>
          ) : null}
        </View>
      ) : processing ? <Skeleton kind="text" count={6} /> : null}
    </>
  );

  return (
    <DetailFrame>
      {mode === "read" && content?.blocks.length ? (
        <View accessibilityLabel={`${Math.round(reading.percent)}% read`} style={{ height: 2, backgroundColor: colors.bgInset }}>
          <View style={{ height: 2, width: `${reading.percent}%`, backgroundColor: colors.accent }} />
        </View>
      ) : null}
      <ScrollView
        ref={reading.scroll}
        accessibilityLabel="Saved article"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        contentContainerStyle={{ gap: space.s8, padding: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}
        scrollEventThrottle={100}
        onScroll={reading.onScroll}
        onContentSizeChange={reading.onContentSizeChange}
      >
        <View style={{ ...COLUMN, gap: space.s6 }}>
          <View style={{ gap: space.s5 }}>
            <View style={{ gap: space.s3 }}>
              {ownsBookmark ? <Crumbs path={bookmark.collectionPath ?? []} onOpen={(collectionId) => router.push(collectionId ? { pathname: "/library", params: { collectionId } } : "/library")} /> : null}
              <Copy role="title1">{bookmark.title?.trim() || siteName || "Untitled"}</Copy>
              <DetailProvenance site={siteName} favicon={favicon} facts={[
                credit !== siteName && credit,
                ownsBookmark ? `saved ${relativeTime(bookmark.createdAt)}` : relativeTime(bookmark.createdAt),
                !!readingTime && `${readingTime} min`,
              ]} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: space.s2 }}>
              {/* No icons: both words and both icon buttons then fit one line at 375 wide, before and after. */}
              {ownsBookmark ? (
                <Button variant={done ? "secondary" : "primary"} onPress={markRead}>{done ? "Mark as unread" : "Mark as read"}</Button>
              ) : (
                <Button variant="primary" loading={saving} onPress={saveHere}>Save to your library</Button>
              )}
              <Button onPress={handleOpenUrl}>Open original</Button>
              {ownsBookmark ? (
                <View style={{ flexDirection: "row", marginLeft: "auto", marginRight: -12 }}>
                  <IconButton ref={shareButton} icon={ShareIcon} label="Share" onPress={share} />
                  <IconButton ref={more} icon={Ellipsis} label="More actions" disabled={deleting} onPress={openMenu} />
                </View>
              ) : null}
            </View>
            {done && finished ? (
              <Notice tone="success" action={isPick && nextPick ? "Next pick" : "Back"} onAction={() => {
                controller.navigationAway();
                if (isPick && nextPick) router.replace(`/bookmark/${nextPick.bookmark.id}`);
                else router.back();
              }}>
                {!isPick ? "Done" : doneCount === visiblePicks.length ? `All ${visiblePicks.length} done` : `Done · ${doneCount} of ${visiblePicks.length}`}
              </Notice>
            ) : null}
          </View>
          {ownsBookmark && bookmark.processingStatus === "failed" ? (
            <BookmarkFailure page code={bookmark.processingFailureCode} url={bookmark.sourceUrl} privateLink={bookmark.isPrivateLink} busy={retryBusy}
              onPaste={() => setPasteOpen(true)} onRetry={() => void retryProcessing()} />
          ) : null}
          {failedPage ? null : mode === "read" ? savedText() : mode === "original" ? (
            <View style={{ gap: space.s4, alignItems: "flex-start" }}>
              <Copy tone="secondary">The original page opens in the in-app browser.</Copy>
              <Button icon={ExternalLink} onPress={handleOpenUrl}>{`Open ${siteName}`}</Button>
              <Button variant="ghost" size="small" icon={ArrowLeft} style={{ marginLeft: -10 }} onPress={() => setMode("article")}>Back to article</Button>
            </View>
          ) : article()}
          {ownsBookmark && bookmark.userNote ? (
            <View style={{ gap: space.s2, alignItems: "flex-start" }}>
              <Copy role="section">Why you saved it</Copy>
              <Copy tone="secondary" selectable>{bookmark.userNote}</Copy>
              <Button size="small" variant="ghost" style={{ marginLeft: -10 }} onPress={editNote}>Edit note</Button>
            </View>
          ) : null}
        </View>
        <View style={{ ...COLUMN, gap: space.s5, borderTopWidth: 1, borderColor: colors.border, paddingTop: space.s2 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -12 }}>
            <IconButton testID="like-button" icon={Heart} tone="like" label={`Like, ${counted(likeCount, "like")}`} text={likeCount ? socialCount(likeCount) : undefined} selected={isLiked} disabled={isLikeLoading} onPress={() => void handleLikeToggle()} />
            <IconButton icon={MessageCircle} label={counted(commentCount, "comment")} text={commentCount ? socialCount(commentCount) : undefined} onPress={() => reading.scroll.current?.scrollToEnd({ animated: !still })} />
            {ownsBookmark ? <IconButton icon={BookmarkIcon} label="Saved" text="Saved" selected hint="Opens what you can do with this save" onPress={openMenu} /> : null}
            <IconButton icon={ShareIcon} label="Share this save" onPress={share} />
          </View>
          <DetailComments key={`${user?.id ?? ""}:${bookmark.id}`} id={bookmark.id} accountId={user?.id} onCount={setCommentCount} />
        </View>
      </ScrollView>
      {ownsBookmark ? <>
        <ActionMenu title="Save actions" visible={moreOpen} anchor={more} onClose={() => setMoreOpen(false)} options={menu} />
        <NoteSheet visible={noteOpen} anchor={more} value={noteDraft} saved={!!bookmark.userNote} onChange={setNoteDraft} onClose={() => setNoteOpen(false)}
          onSave={(note) => {
            if (viewed) controller.note(viewed, note);
            setNoteOpen(false);
          }} />
        <SummarySheet visible={summaryOpen && !!bookmark.isPrivateLink} value={summaryDraft} busy={summaryBusy} error={summaryError || undefined} onChange={setSummaryDraft} onClose={() => setSummaryOpen(false)} onSave={() => void saveSummary()} />
        <PasteSheet visible={pasteOpen && !bookmark.isPrivateLink} value={pasteText} busy={pasteBusy} failed={pasteError} onChange={setPasteText} onSave={() => void submitPaste()}
          onClose={() => {
            cancelRecovery();
            setPasteBusy(false);
            setPasteOpen(false);
          }} />
        <ShareSheet visible={shareOpen} anchor={shareButton} isPublic={isShared} url={shareUrl || undefined} busy={shareBusy} error={shareError} onClose={() => setShareOpen(false)}
          onPublish={() => void publishBookmark()} onUnpublish={() => void handleUnshare()} />
        <TextSizeSheet visible={textSizeOpen} anchor={more} onClose={() => setTextSizeOpen(false)} />
      </> : null}
      <BookmarkActionSheets key={user?.id ?? "signed-out"} accountId={user?.id} selection={selection} controller={controller} onChange={setSelection} onClose={() => setSelection(undefined)} />
      {toast?.undo
        ? <Toast message={toast.message} action="Undo" onAction={toast.undo} onClose={controller.closeToast} />
        : <Toast message={toast?.message} tone={toast?.failed ? "error" : "success"} onClose={controller.closeToast} />}
    </DetailFrame>
  );
}

/** Long lines are hard to read on a tablet. */
const COLUMN = { width: "100%", maxWidth: 680, alignSelf: "center" } as const;
const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** Where the save is kept. Each step opens that part of the Library. */
function Crumbs({ path, onOpen }: { path: { id: string; name: string }[]; onOpen: (id?: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 5 }}>
      <Button size="small" variant="ghost" style={{ marginHorizontal: -10 }} onPress={() => onOpen()}>Library</Button>
      {path.map((part) => (
        <View key={part.id} style={{ flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 5 }}>
          <ChevronRight size={12} strokeWidth={ICON_STROKE} color={colors.fgTertiary} />
          <Button size="small" variant="ghost" style={{ flexShrink: 1, marginHorizontal: -10 }} onPress={() => onOpen(part.id)}>{part.name}</Button>
        </View>
      ))}
    </View>
  );
}
