import React, { useRef } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useNativeSearch } from "@/contexts/SearchContext";
import type { SearchState } from "@/lib/search-controller";
import { radius, space, webEffects } from "@/constants/theme";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { useTheme } from "@/components/ui/theme";
import { scopeSummary } from "./SearchSuggestions";
import { searchErrorMessage } from "./SearchUI";

/** Height the list keeps clear below its last match. */
export const ASK_DOCK_SPACE = 88;

/** Matches fade out over this height before they reach the button. */
const FADE = space.s6;

export const askDockShown = (state: SearchState, canAsk: boolean) =>
  state.phase === "ready" &&
  state.hits.length > 0 &&
  !state.offline &&
  (!!state.ask || canAsk);

const answering = (state: SearchState) => state.ask?.phase === "starting" || state.ask?.phase === "streaming";

/** Floats over the matches. Hidden while there is nothing to ask or show. */
export function SearchAskDock({ canAsk, onShowAnswer }: { canAsk: boolean; onShowAnswer: (button: React.RefObject<View | null>) => void }) {
  const { state, controller } = useNativeSearch();
  const { colors, scheme } = useTheme();
  const button = useRef<View>(null);
  if (!askDockShown(state, canAsk)) return null;
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: FADE, paddingBottom: space.s2, alignItems: "center" }}>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height={FADE}>
        <Defs>
          <LinearGradient id="ask-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={FADE} fill="url(#ask-fade)" />
      </Svg>
      <View style={{ flex: 1, backgroundColor: colors.bg }} />
    </View>
    <View style={{ borderRadius: radius.pill, boxShadow: webEffects[scheme].shadowFloatingNav }}>
      <Button ref={button} variant="primary" icon={Sparkles} onPress={() => {
        Keyboard.dismiss();
        if (!state.ask) void controller.ask();
        onShowAnswer(button);
      }}>{!state.ask ? "Ask your saves" : answering(state) ? "Answering…" : "View answer"}</Button>
    </View>
  </View>;
}

const STATUS = {
  starting: "Finding original article evidence…",
  streaming: "Answering…",
  answered: "Answer complete",
  stopped: "Stopped. This answer is incomplete.",
  abstained: "Not enough original article evidence to answer.",
};

/** An answer from your saves. A number in the text, and the source it stands for, open the same passage. */
export function SearchAnswer({ canAsk }: { canAsk: boolean }) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const answer = state.ask;
  if (!answer) return null;
  const scope = scopeSummary(state.scope, state.facets);
  type Source = (typeof answer.sources)[number];
  const show = (source: Source, passage: Source["passages"][number]) =>
    void controller.preview(source.bookmarkId, source.title, source.domain, passage, "answer");
  const stale = answer.error === "RESULTS_CHANGED" || answer.sources.some(source => !source.passages.length);
  return <>
    <Copy tone="secondary">“{state.intent?.query}”{scope ? ` · ${scope}` : ""}</Copy>
    {answer.text ? <Copy role="reader">
      {answer.text.split(/(\[\d+\])/g).map((piece, index) => {
        const number = Number(/^\[(\d+)\]$/.exec(piece)?.[1]);
        const source = answer.sources.find(item => item.number === number);
        const passage = source?.passages[0];
        return source && passage
          ? <Text key={index} accessibilityRole="link" accessibilityLabel={`Source ${number}: ${source.title}`} style={{ color: colors.accent }} onPress={() => show(source, passage)}>{piece}</Text>
          : piece;
      })}
    </Copy> : null}
    {answer.phase === "error" ? <Notice tone="error">{`This answer is incomplete. ${searchErrorMessage(answer.error)}`}</Notice> : <Copy tone="tertiary">{STATUS[answer.phase]}</Copy>}
    {answer.sources.length ? <View>
      <Copy role="section">Original sources</Copy>
      {answer.sources.map(source => <React.Fragment key={`${answer.runId}:${source.number}`}>
        <ListRow title={`${source.number}. ${source.title}`} detail={source.domain} chevron disabled={!source.passages.length} onPress={() => show(source, source.passages[0])} />
        {source.passages.slice(1).map((passage, index) => <ListRow key={passage.evidenceToken} indent chevron title={`Source ${source.number}, passage ${index + 2}`} onPress={() => show(source, passage)} />)}
      </React.Fragment>)}
    </View> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
      {answering(state) ? <Button onPress={() => controller.stop()}>Stop answer</Button> : stale ? <Button onPress={() => controller.retry()}>Refresh results</Button> : <Button disabled={!canAsk} onPress={() => void controller.ask()}>Ask again</Button>}
      <Button variant="ghost" onPress={() => controller.removeAnswer()}>Remove answer</Button>
    </View>
  </>;
}
