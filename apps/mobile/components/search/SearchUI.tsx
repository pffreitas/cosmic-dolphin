import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Eye } from "lucide-react-native";
import type {
  SearchCoverageV2,
  SearchHitV2,
  SearchRangeV2,
} from "@cosmic-dolphin/api-client";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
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
export function rememberControlNode(
  controller: { rememberControl: (node?: number) => void },
  event?: { nativeEvent?: { target?: unknown } },
) {
  const node = Number(event?.nativeEvent?.target);
  controller.rememberControl(Number.isFinite(node) ? node : undefined);
}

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
      "This passage changed. Refresh results to inspect current evidence.",
    EVIDENCE_EXPIRED:
      "This passage has expired. Refresh results to inspect current evidence.",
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
  return [messages[code] || "This is unavailable right now. Try again.", retry]
    .filter(Boolean)
    .join(" ");
}
export function SearchControl({
  title,
  onPress,
  disabled,
  primary,
  buttonRef,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  buttonRef?: React.Ref<View>;
}) {
  const { colors } = useTheme();
  const { controller } = useNativeSearch();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      ref={buttonRef}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={(event) => {
        rememberControlNode(controller, event);
        onPress();
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        searchStyles.control,
        {
          backgroundColor: primary ? colors.accentFill : colors.bgPanel,
          borderColor: colors.borderStrong,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
          outlineWidth: focused ? 2 : 0,
          outlineColor: colors.focus,
          outlineOffset: 2,
        },
      ]}
    >
      <Text
        style={[
          textStyle("bodySm"),
          {
            color: primary ? colors.accentFg : colors.fg,
            fontFamily: "InterSemibold",
          },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function SearchCopy({
  children,
  heading = false,
}: {
  children: React.ReactNode;
  heading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole={heading ? "header" : undefined}
      style={[
        textStyle(heading ? "title2" : "bodySm"),
        { color: heading ? colors.fg : colors.fgSecondary },
      ]}
    >
      {children}
    </Text>
  );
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

export function SearchRow({
  hit,
  open,
  preview,
}: {
  hit: SearchHitV2;
  open: () => void;
  preview: () => void;
}) {
  const { colors } = useTheme();
  const { state, controller } = useNativeSearch();
  const [focused, setFocused] = useState(false);
  const { evidence } = hit;
  const rejected = state.rejectedEvidenceTokens.has(evidence.evidenceToken);
  const query = hit.match === "literal" ? state.intent?.query : undefined;
  const inTitle = evidence.field === "title";
  const passage = evidenceSegments(evidence.text, evidence.ranges, query);
  const excerpt = excerptSegments(
    evidence.field === "generated_summary"
      ? withoutMarkdown(passage, { inline: true })
      : passage,
  );
  const label = [
    hit.match === "related" ? "Related" : "",
    passageLabels[evidence.field] ?? evidence.field,
  ]
    .filter(Boolean)
    .join(" · ");
  const thisYear = hit.savedAt.getFullYear() === new Date().getFullYear();
  const source = [
    hit.domain,
    hit.savedAt.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: thisYear ? undefined : "numeric",
    }),
    hit.isRead ? "Read" : undefined,
    hit.isArchived ? "Archived" : undefined,
    hit.isPrivateLink ? "Private link" : undefined,
    processingLabels[hit.processingStatus],
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={[searchStyles.result, { borderColor: colors.borderStrong }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open save, ${hit.title}`}
        onPress={(event) => {
          rememberControlNode(controller, event);
          open();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          searchStyles.rowOpen,
          {
            opacity: pressed ? 0.7 : 1,
            outlineWidth: focused ? 2 : 0,
            outlineColor: colors.focus,
            outlineOffset: 2,
          },
        ]}
      >
        <View style={searchStyles.source}>
          <Text style={[textStyle("meta"), { color: colors.fgTertiary }]}>
            {source}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          numberOfLines={4}
          style={[searchStyles.title, { color: colors.fg }]}
        >
          {inTitle && !rejected ? (
            <HighlightedText
              segments={evidenceSegments(
                hit.title,
                evidence.text === hit.title ? evidence.ranges : undefined,
                query,
              )}
            />
          ) : (
            hit.title
          )}
        </Text>
        {rejected ? (
          <SearchCopy>
            This passage has changed. Refresh results to inspect current
            evidence.
          </SearchCopy>
        ) : inTitle && !label.startsWith("Related") ? null : (
          <Text
            numberOfLines={4}
            style={[searchStyles.passage, { color: colors.fgSecondary }]}
          >
            {label ? (
              <Text style={[searchStyles.passageLabel, { color: colors.fg }]}>
                {label}
              </Text>
            ) : null}
            {label && excerpt.length ? "  " : null}
            <HighlightedText segments={excerpt} />
          </Text>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Preview match, ${hit.title}`}
        onPress={(event) => {
          rememberControlNode(controller, event);
          preview();
        }}
        style={({ pressed }) => [
          searchStyles.preview,
          { opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <Eye color={colors.fgTertiary} size={20} />
      </Pressable>
      {rejected ? (
        <SearchControl
          title="Refresh results"
          onPress={() => controller.retry()}
        />
      ) : null}
    </View>
  );
}
export const searchStyles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: space.s4, paddingBottom: space.s6 },
  control: {
    minHeight: 48,
    paddingHorizontal: space.s3,
    paddingVertical: space.s3,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    flexShrink: 1,
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.s2,
    alignItems: "center",
  },
  result: {
    paddingTop: space.s5,
    paddingBottom: space.s6,
    gap: space.s3,
    borderBottomWidth: 1,
  },
  rowOpen: { gap: space.s2 },
  source: { minHeight: 28, paddingRight: 44, justifyContent: "center" },
  title: {
    fontFamily: "SourceSerifSemibold",
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.4,
  },
  passage: {
    fontFamily: "SourceSerif",
    fontSize: 16.5,
    lineHeight: 24,
    marginTop: space.s1,
  },
  passageLabel: { fontFamily: "InterSemibold", fontSize: 13 },
  preview: {
    position: "absolute",
    top: space.s4,
    right: -space.s3,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: { gap: space.s3, padding: space.s4, borderRadius: radius.md },
  quote: { fontFamily: "SourceSerif", fontSize: 19, lineHeight: 29 },
});
