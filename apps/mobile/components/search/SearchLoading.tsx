import React, { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { textStyle } from "@/constants/fonts";
import { motion, radius, space } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { searchStyles } from "./SearchUI";

export const findingSavesMessage = "Finding your saves…";
export const loadingMoreMatchesMessage = "Loading more matches…";
export const stillLookingMessage = "Still looking through your saves";

const SLOW_AFTER_MS = 3000;
const SWEEP_MS = 1600;
/** Header, filters and footer around the placeholders on the search screen. */
const SURROUNDINGS = 260;
const BAND_WIDTH = 0.62;

/** Line widths, as a share of the column, for the matches that will replace them. */
const placeholderMatches = [
  { source: 38, title: [78, 44], passage: [100, 94, 98, 61] },
  { source: 32, title: [70, 56], passage: [97, 100, 52] },
  { source: 41, title: [88, 30], passage: [100, 92, 70] },
] as const;

/** Placeholders on the same lines as the matches, so nothing moves when they arrive. */
export function SearchLoading({
  more = false,
  reducedMotion,
}: {
  more?: boolean;
  reducedMotion: boolean;
}) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (more) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [more]);
  const message = more
    ? loadingMoreMatchesMessage
    : slow
      ? stillLookingMessage
      : findingSavesMessage;
  return (
    <Animated.View
      testID="search-loading"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      exiting={FadeOut.duration(motion.durationFast).reduceMotion(
        ReduceMotion.System,
      )}
      style={[
        styles.clip,
        !more && [
          styles.page,
          { height: Math.max(height - SURROUNDINGS, SURROUNDINGS) },
        ],
      ]}
    >
      {(more ? placeholderMatches.slice(0, 1) : placeholderMatches).map(
        (match) => (
          <PlaceholderMatch key={match.source} {...match} />
        ),
      )}
      {reducedMotion ? null : <LightBand />}
      {more ? null : (
        <Gradient id="search-loading-fade" y2="1">
          <Stop offset="0.4" stopColor={colors.bg} stopOpacity={0} />
          <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
        </Gradient>
      )}
      {slow ? (
        <Animated.Text
          entering={FadeIn.duration(motion.duration).reduceMotion(
            ReduceMotion.System,
          )}
          style={[textStyle("meta"), styles.slow, { color: colors.fgTertiary }]}
        >
          {stillLookingMessage}
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

function PlaceholderMatch({
  source,
  title,
  passage,
}: (typeof placeholderMatches)[number]) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const line = (width: number, lineHeight: number, barHeight: number) => (
    <View
      key={width}
      style={[styles.line, { minHeight: lineHeight * fontScale }]}
    >
      <View
        style={{
          width: `${width}%`,
          height: barHeight * fontScale,
          borderRadius: radius.xs,
          backgroundColor: colors.bgInset,
        }}
      />
    </View>
  );
  return (
    <View style={[searchStyles.result, { borderColor: colors.border }]}>
      <View style={searchStyles.rowOpen}>
        <View style={searchStyles.source}>{line(source, 17.5, 9)}</View>
        <View>
          {title.map((width) => line(width, searchStyles.title.lineHeight, 17))}
        </View>
        <View style={{ marginTop: searchStyles.passage.marginTop }}>
          {passage.map((width) =>
            line(width, searchStyles.passage.lineHeight, 10),
          )}
        </View>
      </View>
    </View>
  );
}

/** One band of light, in the page colour, so it shows only where it crosses a placeholder. */
function LightBand() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: SWEEP_MS,
        easing: Easing.bezier(0.4, 0, 0.5, 1),
      }),
      -1,
    );
    return () => cancelAnimation(progress);
  }, [progress]);
  const band = width * BAND_WIDTH;
  const sweep = useAnimatedStyle(() => ({
    transform: [
      { translateX: -1.4 * band + progress.value * (width + 1.8 * band) },
      { skewX: "-14deg" },
    ],
  }));
  return (
    <Animated.View
      testID="search-loading-light"
      style={[styles.band, { width: band }, sweep]}
    >
      <Gradient id="search-loading-light" x2="1">
        <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
        <Stop offset="0.5" stopColor={colors.bg} stopOpacity={0.86} />
        <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
      </Gradient>
    </Animated.View>
  );
}

function Gradient({
  id,
  x2 = "0",
  y2 = "0",
  children,
}: {
  id: string;
  x2?: string;
  y2?: string;
  children: React.ReactElement[];
}) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
          {children}
        </LinearGradient>
      </Defs>
      <Rect width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  // Cancels the list header's gap, which the matches do not have.
  page: { marginTop: -space.s2 },
  line: { justifyContent: "center" },
  band: { position: "absolute", top: 0, bottom: 0, left: 0 },
  slow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: space.s5,
    textAlign: "center",
  },
});
