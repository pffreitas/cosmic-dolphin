import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SearchHitV2 } from "@cosmic-dolphin/api-client";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { useNativeSearch } from "@/contexts/SearchContext";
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
        const node = Number(event?.nativeEvent.target);
        controller.rememberControl(Number.isFinite(node) ? node : undefined);
        onPress();
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        searchStyles.control,
        {
          backgroundColor: primary ? colors.accent : colors.bgPanel,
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
  const rejected = state.rejectedEvidenceTokens.has(hit.evidence.evidenceToken);
  return (
    <View style={[searchStyles.result, { borderColor: colors.border }]}>
      <View style={searchStyles.wrap}>
        <Text style={[textStyle("meta"), { color: colors.accent }]}>
          {hit.match === "literal" ? "Literal match" : "Related"}
        </Text>
        <SearchCopy>
          {hit.domain} · {hit.savedAt.toLocaleDateString()}
        </SearchCopy>
      </View>
      <Text
        accessibilityRole="header"
        style={[searchStyles.title, { color: colors.fg }]}
      >
        {hit.title}
      </Text>
      <SearchCopy>
        {[
          hit.collectionPath.map((c) => c.name).join(" / "),
          hit.isRead ? "Read" : "Unread",
          hit.isArchived ? "Archived" : undefined,
          hit.isPrivateLink ? "Private link" : undefined,
          hit.processingStatus !== "completed"
            ? hit.processingStatus
            : undefined,
          hit.readingTimeMinutes ? `${hit.readingTimeMinutes} min` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      </SearchCopy>
      {rejected ? (
        <SearchCopy>
          This passage has changed. Refresh results to inspect current evidence.
        </SearchCopy>
      ) : (
        <View
          style={{
            gap: space.s2,
            borderLeftWidth: 2,
            borderLeftColor: colors.accentBorder,
            paddingLeft: space.s3,
          }}
        >
          <Text style={[textStyle("label"), { color: colors.fgSecondary }]}>
            {fieldNames[hit.evidence.field]}
          </Text>
          <Text
            style={{
              fontFamily: "Inter",
              fontSize: 16,
              lineHeight: 26,
              color: colors.fgSecondary,
            }}
          >
            {hit.evidence.text}
          </Text>
        </View>
      )}
      {hit.tags.length ? <SearchCopy>{hit.tags.join(" · ")}</SearchCopy> : null}
      <View style={searchStyles.wrap}>
        <SearchControl title="Open save" onPress={open} />
        <SearchControl title="Preview match" onPress={preview} />
        {rejected ? (
          <SearchControl
            title="Refresh results"
            onPress={() => controller.retry()}
          />
        ) : null}
      </View>
    </View>
  );
}
export const searchStyles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: space.s5, paddingBottom: space.s6, gap: space.s3 },
  control: {
    minHeight: 48,
    paddingHorizontal: space.s3,
    paddingVertical: space.s3,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.sm,
    flexShrink: 1,
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.s2,
    alignItems: "center",
  },
  result: {
    paddingVertical: space.s5,
    gap: space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: "SourceSerifSemibold", fontSize: 23, lineHeight: 30 },
  notice: { gap: space.s3, padding: space.s4, borderRadius: radius.md },
  answer: {
    padding: space.s4,
    gap: space.s3,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  quote: { fontFamily: "SourceSerif", fontSize: 19, lineHeight: 29 },
});
