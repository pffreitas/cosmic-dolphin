import React, { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useRouter } from "expo-router";
import { CircleAlert, CircleCheck, Clock, LoaderCircle } from "lucide-react-native";
import { CaptureSource, CapturePlatform, type Bookmark as ContractBookmark, type BookmarkProcessingEvent } from "@cosmic-dolphin/api-client";
import { radius, space } from "@/constants/theme";
import { useCaptures, type Capture } from "@/contexts/CaptureContext";
import type { Bookmark } from "@/lib/api";
import type { StoryActions } from "@/lib/bookmark-actions";
import { MobileAPI } from "@/lib/mobile-api";
import { BookmarkFailure } from "./BookmarkFailure";
import { Button } from "./ui/Button";
import { Copy } from "./ui/Copy";
import { FaviconChip } from "./ui/FaviconChip";
import { ICON_STROKE, LARGEST_TEXT, useTheme } from "./ui/theme";
import { domainFor, relativeTime } from "./web-home/data";

type FailedActions = (bookmark: ContractBookmark) => Pick<StoryActions, "done" | "later">;
const PHASES: Record<string, string> = { fetch: "Fetching page…", extract: "Extracting content…", summarise: "Summarising…", tag: "Tagging…", file: "Filing into a topic…" };
const date = (value?: string | Date | null) => value ? new Date(value) : undefined;

/** One link on its way into the Library: what is happening to it now, and what you can do. */
function CaptureRow({ capture, onCompleted, failedActions }: { capture: Capture; onCompleted?: () => void; failedActions?: FailedActions }) {
  const { retry, remove, updateBookmark } = useCaptures();
  const { colors } = useTheme();
  const router = useRouter();
  const stacked = useWindowDimensions().fontScale >= LARGEST_TEXT;
  const [events, setEvents] = useState<BookmarkProcessingEvent[]>([]);
  /** The held row stays as Home was built, so the strip itself remembers that its save finished. */
  const [finished, setFinished] = useState<Bookmark>();
  const bookmark = finished ?? capture.bookmark;
  const id = capture.bookmark?.id;
  const processing = !finished && capture.bookmark?.processingStatus === "processing";
  useEffect(() => {
    if (!id || !processing) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const timeline = await MobileAPI.processingTimeline(id, controller.signal, capture.entry.userId);
        if (controller.signal.aborted) return;
        setEvents(timeline.events);
        if (onCompleted) {
          if (timeline.bookmark.processingStatus !== "processing") { setFinished(timeline.bookmark); onCompleted(); }
        } else updateBookmark(capture.id, timeline.bookmark);
        if (timeline.bookmark.processingStatus === "processing") timer = setTimeout(load, Math.max(250, timeline.pollAfterMs));
      } catch { if (!controller.signal.aborted) timer = setTimeout(load, 5000); }
    };
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, processing, capture.id, capture.entry.userId, updateBookmark, onCompleted]);

  const site = domainFor(capture.entry.url);
  const unsent = capture.status === "failed";
  const unread = bookmark?.processingStatus === "failed";
  const phase = [...events].reverse().find(event => event.kind === "phase" && (event.status === "running" || event.status === "failed"))?.phase;
  const path = bookmark?.collectionPath?.map(part => part.name).join(" / ");
  const status = unsent ? "Couldn't save this link"
    : capture.status === "queued" ? "Saved on this phone. Cosmic reads it when you open the app."
      : processing || capture.status === "saving" ? (phase && PHASES[phase]) || (processing ? "Cosmic is reading it…" : "Saving…")
        : capture.alreadySaved ? "Already in your Library" : "Saved privately to your Library";
  const Mark = unsent ? CircleAlert : capture.status === "queued" ? Clock : CircleCheck;
  const contract = () => ({ ...bookmark, createdAt: date(bookmark!.createdAt), updatedAt: date(bookmark!.updatedAt), readAt: date(bookmark!.readAt), laterUntil: date(bookmark!.laterUntil), captureQueuedAt: date(bookmark!.captureQueuedAt) }) as ContractBookmark;
  const actions = unread ? failedActions?.(contract()) : undefined;
  return <View accessibilityLiveRegion="polite" style={{ gap: space.s2, paddingHorizontal: space.s4, paddingTop: space.s3, paddingBottom: 6, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.bgSubtle }}>
    <View style={stacked ? undefined : { flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flexGrow: stacked ? 0 : 1, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <FaviconChip domain={site} />
        <View style={{ flexShrink: 1 }}><Copy role="title3" lines={1}>{bookmark?.title || capture.entry.title || capture.entry.url.replace(/^https?:\/\/(www\.)?|\/$/g, "")}</Copy></View>
      </View>
      <Copy role="meta" tone="tertiary">{relativeTime(capture.entry.queuedAt)}</Copy>
    </View>
    {unread && bookmark ? <>
      <BookmarkFailure code={bookmark.processingFailureCode} url={bookmark.sourceUrl} privateLink={bookmark.isPrivateLink}
        onPaste={() => router.push(`/bookmark/${bookmark.id}?paste=1`)} onRetry={() => router.push(`/bookmark/${bookmark.id}?retry=1`)} />
      {actions ? <Row>
        {actions.done ? <Button size="small" variant="ghost" onPress={actions.done}>Mark done</Button> : null}
        {actions.later ? <Button size="small" variant="ghost" onPress={actions.later}>Later</Button> : null}
      </Row> : null}
    </> : <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.s3, rowGap: space.s2 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 180, flexDirection: "row", gap: 7 }}>
        <View style={{ marginTop: 1.5 }}>{processing || capture.status === "saving" ? <Working /> : <Mark size={14} strokeWidth={ICON_STROKE} color={unsent ? colors.danger : colors.fgTertiary} />}</View>
        <View style={{ flex: 1 }}><Copy role="meta" tone="secondary">{path && !processing && !unsent ? `${status} · ${path}` : status}</Copy></View>
      </View>
      <Row>
        {unsent && capture.entry.failure !== "rejected" ? <Button size="small" about={site} onPress={() => retry(capture.id)}>Retry</Button> : null}
        {unsent ? <Button size="small" variant="ghost" about={site} onPress={() => remove(capture.id)}>Remove</Button> : null}
        {!unsent && bookmark ? <Button size="small" variant="ghost" style={{ marginRight: -10 }} about={bookmark.title || site} hint={processing ? path : undefined} onPress={() => router.push(`/bookmark/${bookmark.id}`)}>Open</Button> : null}
      </Row>
    </View>}
  </View>;
}
const Row = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.s2, marginVertical: 6 }}>{children}</View>;

/** Turns while a page is being read. Still when motion is reduced; the words beside it say the same. */
function Working() {
  const { colors } = useTheme();
  const turn = useSharedValue(0);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  useEffect(() => { turn.value = withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1, false, undefined, ReduceMotion.System); }, [turn]);
  return <Animated.View style={turning}><LoaderCircle size={14} strokeWidth={2} color={colors.accent} /></Animated.View>;
}

/** Links that are not in the list below yet: waiting, being read, or refused. */
export function CaptureStatus({ loadedIds = [], pendingBookmarks = [], onCompleted, failedActions }: { loadedIds?: string[]; pendingBookmarks?: Bookmark[]; onCompleted?: () => void; failedActions?: FailedActions }) {
  const { captures, acknowledge, revision } = useCaptures();
  const ids = loadedIds.join("\0");
  useEffect(() => { acknowledge(ids.split("\0")); }, [ids, acknowledge, revision]);
  return <>
    {captures.filter(capture => !capture.bookmark || capture.bookmark.processingStatus === "processing" || !loadedIds.includes(capture.bookmark.id)).map(capture => <CaptureRow key={capture.id} capture={capture} failedActions={failedActions} />)}
    {pendingBookmarks.filter(bookmark => !captures.some(capture => capture.bookmark?.id === bookmark.id)).map(bookmark => <CaptureRow key={`feed:${bookmark.id}`} onCompleted={onCompleted} failedActions={failedActions} capture={{
      id: `feed:${bookmark.id}`, status: "saved", bookmark,
      entry: { id: bookmark.id, url: bookmark.sourceUrl, userId: bookmark.userId, queuedAt: bookmark.createdAt,
        captureSource: Object.values(CaptureSource).find(value => value === bookmark.captureSource) ?? CaptureSource.SaveSheet, capturePlatform: Object.values(CapturePlatform).find(value => value === bookmark.capturePlatform) ?? CapturePlatform.Unknown, attempts: 1 },
    }} />)}
  </>;
}
