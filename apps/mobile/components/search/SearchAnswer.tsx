import React from "react";
import { Text, View } from "react-native";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { space } from "@/constants/theme";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  searchStyles as styles,
  searchErrorMessage,
} from "./SearchUI";
export function SearchAnswer({
  canAsk,
  scope,
}: {
  canAsk: boolean;
  scope: string;
}) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const answer = state.ask;
  if (!answer) return null;
  const active = answer.phase === "starting" || answer.phase === "streaming";
  const cite = (number: number) => {
    const source = answer.sources.find((s) => s.number === number);
    if (source?.passages[0])
      void controller.preview(
        source.bookmarkId,
        source.title,
        source.domain,
        source.passages[0],
      );
  };
  return (
    <View
      style={[
        styles.answer,
        { borderColor: colors.border, backgroundColor: colors.bgSubtle },
      ]}
    >
      <Copy heading>From your saves</Copy>
      <Copy>
        Answer for “{state.intent?.query}” · {scope}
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
                {numbers.map((n) => (
                  <Control
                    key={n}
                    title={`Inspect citation [${n}]`}
                    disabled={
                      !answer.sources.find((s) => s.number === n)?.passages
                        .length
                    }
                    onPress={() => cite(n)}
                  />
                ))}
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
        {answer.error === "RESULTS_CHANGED" ? (
          <Control title="Refresh results" onPress={() => controller.retry()} />
        ) : null}
      </View>
      {answer.sources.map((source) => (
        <View
          key={`${answer.runId}:${source.number}`}
          style={{ gap: space.s2 }}
        >
          <Control
            title={`[${source.number}] ${source.title} · ${source.domain}`}
            disabled={!source.passages.length}
            onPress={() => cite(source.number)}
          />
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
                )
              }
            />
          ))}
        </View>
      ))}
    </View>
  );
}
