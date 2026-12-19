import React from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Sparkles } from "lucide-react-native";
import { scopeSummary } from "./SearchSuggestions";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  searchStyles as styles,
  searchErrorMessage,
} from "./SearchUI";
export function SearchMatchHeader({
  partial,
  changedDraft,
  canAsk,
  onShowAnswer,
}: {
  partial: boolean;
  changedDraft: boolean;
  canAsk: boolean;
  onShowAnswer: () => void;
}) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const activeAsk =
    state.ask?.phase === "starting" || state.ask?.phase === "streaming";
  const askLabel = state.ask
    ? activeAsk
      ? "Answering…"
      : "View answer"
    : changedDraft
      ? "Submit search first"
      : "Ask your saves";
  const canShowAnswer = !!state.ask || canAsk;
  return (
    <View style={[local.matches, { borderBottomColor: colors.border }]}>
      <Text
        accessibilityRole="header"
        style={[textStyle("title2"), { color: colors.fg }]}
      >
        {state.hits.length} {state.hits.length === 1 ? "match" : "matches"}
        {partial ? " loaded" : ""}
      </Text>
      {!state.offline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={askLabel}
          accessibilityState={{ disabled: !canShowAnswer }}
          disabled={!canShowAnswer}
          onPress={() => {
            Keyboard.dismiss();
            if (!state.ask) void controller.ask();
            onShowAnswer();
          }}
          style={({ pressed }) => [
            local.ask,
            {
              backgroundColor: colors.accentSoft,
              opacity: !canShowAnswer ? 0.55 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Sparkles color={colors.accent} size={space.s4} />
          <Text
            style={[
              textStyle("bodySm"),
              {
                fontFamily: "InterSemibold",
                color: colors.accent,
              },
            ]}
          >
            {askLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SearchAnswer({ canAsk }: { canAsk: boolean }) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const answer = state.ask;
  if (!answer) return null;
  const scope =
    scopeSummary(state.scope, state.facets) ||
    "All your saves · Including Archive";
  const active = answer.phase === "starting" || answer.phase === "streaming";
  const cite = (number: number) => {
    const source = answer.sources.find((s) => s.number === number);
    if (source?.passages[0])
      void controller.preview(
        source.bookmarkId,
        source.title,
        source.domain,
        source.passages[0],
        "answer",
      );
  };
  return (
    <>
      <Copy>
        “{state.intent?.query}” · {scope}
      </Copy>
      {answer.text
        .split(/(?<=\]\s)/u)
        .filter(Boolean)
        .map((sentence, index) => {
          const numbers = [
            ...new Set(
              Array.from(sentence.matchAll(/\[(\d+)\]/g), (m) => Number(m[1])),
            ),
          ];
          return (
            <View key={index} style={{ gap: space.s2 }}>
              <Text
                style={[
                  textStyle("body"),
                  { color: colors.fg, lineHeight: 26 },
                ]}
              >
                {sentence}
              </Text>
              <View style={styles.wrap}>
                {numbers.map((n) => {
                  const disabled = !answer.sources.find((s) => s.number === n)
                    ?.passages.length;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={`Inspect citation [${n}]`}
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      style={({ pressed }) => [
                        local.citation,
                        {
                          backgroundColor: colors.accentSoft,
                          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
                        },
                      ]}
                      onPress={() => cite(n)}
                    >
                      <Text
                        style={[textStyle("bodySm"), { color: colors.accent }]}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      <Copy>
        {answer.phase === "abstained"
          ? "Not enough original article evidence to answer."
          : answer.phase === "answered"
            ? "Answer complete"
            : answer.phase === "stopped"
              ? "Stopped · received answer is incomplete"
              : answer.phase === "error"
                ? `Incomplete answer · ${searchErrorMessage(answer.error)}`
                : answer.phase === "starting"
                  ? "Finding original article evidence…"
                  : "Answering…"}
      </Copy>
      {answer.sources.length ? <Copy heading>Original sources</Copy> : null}
      {answer.sources.map((source) => (
        <View
          key={`${answer.runId}:${source.number}`}
          style={{ gap: space.s2 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`[${source.number}] ${source.title} · ${source.domain}`}
            accessibilityState={{ disabled: !source.passages.length }}
            style={({ pressed }) => [
              local.source,
              {
                borderColor: colors.border,
                opacity: !source.passages.length ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
            disabled={!source.passages.length}
            onPress={() => cite(source.number)}
          >
            <View
              style={[local.number, { backgroundColor: colors.accentSoft }]}
            >
              <Text style={[textStyle("body"), { color: colors.accent }]}>
                {source.number}
              </Text>
            </View>
            <View style={styles.fill}>
              <Text style={[textStyle("body"), { color: colors.fg }]}>
                {source.title}
              </Text>
              <Text style={[textStyle("meta"), { color: colors.fgSecondary }]}>
                {source.domain}
              </Text>
            </View>
            <ChevronRight color={colors.fgTertiary} size={space.s4} />
          </Pressable>
          {source.passages.slice(1).map((p, i) => (
            <Control
              key={p.evidenceToken}
              title={`Source ${source.number}, passage ${i + 2}`}
              onPress={() =>
                void controller.preview(
                  source.bookmarkId,
                  source.title,
                  source.domain,
                  p,
                  "answer",
                )
              }
            />
          ))}
        </View>
      ))}
      <View style={styles.wrap}>
        {active ? (
          <Control title="Stop answer" onPress={() => controller.stop()} />
        ) : (
          <Control
            title="Retry Ask"
            disabled={!canAsk}
            onPress={() => void controller.ask()}
          />
        )}
        <Control
          title="Remove answer"
          onPress={() => controller.removeAnswer()}
        />
        {answer.error === "RESULTS_CHANGED" ||
        answer.sources.some((source) => !source.passages.length) ? (
          <Control title="Refresh results" onPress={() => controller.retry()} />
        ) : null}
      </View>
    </>
  );
}
const local = StyleSheet.create({
  matches: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s2,
    paddingVertical: space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  ask: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    minHeight: 44,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
  },
  citation: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  source: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s3,
    paddingBottom: space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  number: {
    width: space.s6,
    minHeight: space.s6,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
