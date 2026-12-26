import React, { useEffect } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Circle, CircleAlert, CircleCheck, LoaderCircle } from "lucide-react-native";
import type { BookmarkProcessingEvent } from "@cosmic-dolphin/api-client";
import { space } from "@/constants/theme";
import { Copy } from "./ui/Copy";
import { ICON_STROKE, textStyle, useTheme } from "./ui/theme";

const PHASES = [
  ["fetch", "Fetching page", "Fetched page"],
  ["extract", "Extracting content", "Extracted content"],
  ["summarise", "Summarising", "Summarised"],
  ["tag", "Tagging", "Tagged"],
  ["file", "Filing into a topic", "Filed"],
] as const;

/** Turns while a page is being read. Still when motion is reduced; the words beside it say the same. */
export function Working() {
  const { colors } = useTheme();
  const turn = useSharedValue(0);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  useEffect(() => { turn.value = withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1, false, undefined, ReduceMotion.System); }, [turn]);
  return <Animated.View style={turning}><LoaderCircle size={14} strokeWidth={2} color={colors.accent} /></Animated.View>;
}

/** What Cosmic has done with a page and what is left. It shows only what the server reported. */
export function PendingPhases({ events }: { events: BookmarkProcessingEvent[] }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const line = (textStyle("bodySm").lineHeight ?? 21) * fontScale;
  return <View accessibilityLabel="Processing phases" accessibilityLiveRegion="polite" style={{ gap: 6 }}>
    {PHASES.map(([phase, running, completed]) => {
      const status = events.filter(value => value.kind === "phase" && value.phase === phase).sort((a, b) => b.sequence - a.sequence)[0]?.status;
      const Mark = status === "completed" ? CircleCheck : status === "failed" ? CircleAlert : Circle;
      return <View key={phase} style={{ flexDirection: "row", gap: space.s2 }}>
        <View style={{ height: line, justifyContent: "center" }}>
          {status === "running" ? <Working /> : <Mark size={14} strokeWidth={ICON_STROKE} color={status === "completed" ? colors.success : status === "failed" ? colors.danger : colors.fgTertiary} />}
        </View>
        <View style={{ flex: 1 }}><Copy tone={status === "running" ? "primary" : status ? "secondary" : "tertiary"}>{status === "completed" ? completed : status === "running" ? `${running}…` : running}</Copy></View>
      </View>;
    })}
  </View>;
}
