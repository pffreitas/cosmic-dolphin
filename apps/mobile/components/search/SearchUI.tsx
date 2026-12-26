import React, { useRef } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Eye } from "lucide-react-native";
import type {
  SearchCoverageV2,
  SearchHitV2,
  SearchRangeV2,
} from "@cosmic-dolphin/api-client";
import { radius, space } from "@/constants/theme";
import { Copy } from "@/components/ui/Copy";
import { IconButton } from "@/components/ui/IconButton";
import { Notice } from "@/components/ui/Notice";
import { TARGET, useTheme } from "@/components/ui/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { useNativeSearch } from "@/contexts/SearchContext";
import {
  excerptSegments,
  withoutMarkdown,
  type EvidenceSegment,
} from "@/lib/search-excerpt";
export const fieldNames: Record<string, string> = {
  title: "Title",
  url: "URL",
  tags: "Tags",
  description: "Description",
  note: "Your note",
  private_description: "Private description",
  generated_summary: "Generated brief",
  article: "Original article",
  content: "Stored content",
};

export function evidenceSegments(
  text: string,
  ranges?: readonly SearchRangeV2[],
  query?: string,
): EvidenceSegment[] {
  if (!text) return [];
  const points = Array.from(text);
  const valid = (ranges ?? [])
    .filter(
      (r) =>
        Number.isInteger(r?.start) &&
        Number.isInteger(r?.end) &&
        r.start >= 0 &&
        r.end > r.start &&
        r.end <= points.length,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (valid.length) {
    const merged: { start: number; end: number }[] = [];
    for (const range of valid) {
      const last = merged[merged.length - 1];
      if (last && range.start <= last.end)
        last.end = Math.max(last.end, range.end);
      else merged.push({ ...range });
    }
    const segments: EvidenceSegment[] = [];
    let cursor = 0;
    for (const range of merged) {
      if (range.start > cursor)
        segments.push({
          text: points.slice(cursor, range.start).join(""),
          highlight: false,
        });
      segments.push({
        text: points.slice(range.start, range.end).join(""),
        highlight: true,
      });
      cursor = range.end;
    }
    if (cursor < points.length)
      segments.push({ text: points.slice(cursor).join(""), highlight: false });
    return segments;
  }
  const needle = (query ?? "").trim();
  if (!needle) return [{ text, highlight: false }];
  const haystack = text.toLowerCase();
  if (haystack.length !== text.length) return [{ text, highlight: false }];
  const target = needle.toLowerCase();
  const segments: EvidenceSegment[] = [];
  let cursor = 0;
  for (;;) {
    const at = haystack.indexOf(target, cursor);
    if (at < 0) break;
    if (at > cursor)
      segments.push({ text: text.slice(cursor, at), highlight: false });
    segments.push({
      text: text.slice(at, at + target.length),
      highlight: true,
    });
    cursor = at + target.length;
  }
  if (cursor < text.length || !segments.length)
    segments.push({ text: text.slice(cursor), highlight: false });
  return segments.filter((s) => s.text.length > 0);
}

export const PASSAGE_CHANGED = "This passage has changed. Refresh results to see it as it is now.";
/** What these results leave out, or nothing when they are complete. */
export function relatedCoverageNote(
  coverage?: SearchCoverageV2,
): string | undefined {
  if (coverage?.status !== "limited") return undefined;
  if (coverage.semantic !== "ok")
    return "Related matches didn't load this time. Search again to include them.";
  const saves = coverage.unembeddedSaves;
  if (saves > 0)
    return `${saves} ${saves === 1 ? "save" : "saves"} can only be found by exact words for now.`;
  return undefined;
}

export function searchErrorMessage(error?: string) {
  const [code, retry] = (error || "").split(" · ");
  const messages: Record<string, string> = {
    INVALID_QUERY: "Use a search of up to 500 characters.",
    NOT_FOUND:
      "This save or filter is no longer available. Reset your filters to search again.",
    RESULTS_CHANGED:
      "Your Library changed. Refresh these results before continuing.",
    CURSOR_EXPIRED: "These results have expired. Refresh to start again.",
    EVIDENCE_CHANGED:
      "This passage changed. Refresh results to see it as it is now.",
    EVIDENCE_EXPIRED:
      "This passage has expired. Refresh results to see it as it is now.",
    SEARCH_TIMEOUT: "Search took too long. Try again.",
    ASK_TIMEOUT: "The answer took too long. Retry when you are ready.",
    NETWORK_UNAVAILABLE: "Connect to the internet and try again.",
    RATE_LIMITED: "Please wait before trying again.",
    STREAM_INVALID:
      "The answer connection was interrupted. Received text is incomplete.",
    GROUNDING_FAILED:
      "The answer could not be verified against your original articles.",
    ASK_OUTPUT_LIMIT:
      "The answer reached its length limit. Received text is incomplete.",
    AUTH_REQUIRED: "Sign in to continue.",
  };
  return [messages[code] || "Try again.", retry]
    .filter(Boolean)
    .join(" ");
}
/** Where a passage came from. Article text needs no label; generated text always does. */
const passageLabels: Record<string, string> = {
  ...fieldNames,
  generated_summary: "Brief",
  article: "",
  content: "",
  description: "",
};

const processingLabels: Record<SearchHitV2["processingStatus"], string> = {
  idle: "Not processed yet",
  processing: "Processing",
  failed: "Processing failed",
  completed: "",
};

export function hitDetail(hit: SearchHitV2): string {
  return [
    hit.collectionPath.map((c) => c.name).join(" / "),
    hit.isRead ? "Read" : "Unread",
    hit.readingTimeMinutes ? `${hit.readingTimeMinutes} min` : undefined,
    ...hit.tags,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function HighlightedText({
  segments,
}: {
  segments: readonly EvidenceSegment[];
}) {
  const { colors } = useTheme();
  return segments.map((segment, index) => (
    <Text
      key={index}
      style={
        segment.highlight
          ? { backgroundColor: colors.hlBg, color: colors.fg }
          : undefined
      }
    >
      {segment.text}
    </Text>
  ));
}

/** The line above a match. The eye button is centred on it. */
export const SOURCE_LINE = 28;
/** VoiceOver goes by where things start, so the match starts as high as its eye button and is read before it. */
const BEFORE_PREVIEW = Platform.OS === "ios" ? { marginTop: (SOURCE_LINE - TARGET) / 2, paddingTop: (TARGET - SOURCE_LINE) / 2 } : undefined;

/** A match: open the save, or look at the passage that matched. */
export function SearchRow({ hit, open, preview }: {
  hit: SearchHitV2; open: () => void;
  /** Gets its own button, so focus can return there. */
  preview: (button: React.RefObject<View | null>) => void;
}) {
  const { colors } = useTheme();
  const { state, controller } = useNativeSearch();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const eye = useRef<View>(null);
  const { evidence } = hit;
  const rejected = state.rejectedEvidenceTokens.has(evidence.evidenceToken);
  const query = hit.match === "literal" ? state.intent?.query : undefined;
  const inTitle = evidence.field === "title";
  const passage = evidenceSegments(evidence.text, evidence.ranges, query);
  const excerpt = excerptSegments(evidence.field === "generated_summary" ? withoutMarkdown(passage, { inline: true }) : passage);
  const label = [hit.match === "related" ? "Related" : "", passageLabels[evidence.field] ?? evidence.field].filter(Boolean).join(" · ");
  const thisYear = hit.savedAt.getFullYear() === new Date().getFullYear();
  const source = [
    hit.domain,
    hit.savedAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: thisYear ? undefined : "numeric" }),
    hit.isRead ? "Read" : undefined,
    hit.isArchived ? "Archived" : undefined,
    hit.isPrivateLink ? "Private link" : undefined,
    processingLabels[hit.processingStatus],
  ].filter(Boolean).join(" · ");
  return <View style={{ gap: space.s3, paddingVertical: space.s4, borderBottomWidth: 1, borderColor: colors.border }}>
    <Pressable {...focusEvents} accessibilityRole="button" accessibilityLabel={`Open save, ${hit.title}`} onPress={open}
      style={({ pressed }) => [{ gap: space.s1, borderRadius: radius.sm, opacity: pressed ? 0.7 : 1 }, BEFORE_PREVIEW, focusStyle]}>
      <View style={{ minHeight: SOURCE_LINE, justifyContent: "center", paddingRight: TARGET }}><Copy role="meta" tone="tertiary">{source}</Copy></View>
      <Copy role="title2" heading lines={4}>
        {inTitle && !rejected ? <HighlightedText segments={evidenceSegments(hit.title, evidence.text === hit.title ? evidence.ranges : undefined, query)} /> : hit.title}
      </Copy>
      {rejected || inTitle && !label.startsWith("Related") ? null : <Copy role="reader" tone="secondary" lines={4}>
        {label ? <Copy strong>{label}</Copy> : null}
        {label && excerpt.length ? "  " : null}
        <HighlightedText segments={excerpt} />
      </Copy>}
    </Pressable>
    <View style={{ position: "absolute", top: space.s4 + (SOURCE_LINE - TARGET) / 2, right: -space.s3 }}>
      <IconButton ref={eye} icon={Eye} label={`Preview match, ${hit.title}`} onPress={() => preview(eye)} />
    </View>
    {rejected ? <Notice action="Refresh results" onAction={() => controller.retry()}>{PASSAGE_CHANGED}</Notice> : null}
  </View>;
}
