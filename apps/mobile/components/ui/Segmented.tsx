import React, { useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { motion, radius, effects } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { CONTROL_SCALE, GUTTER, sansFont, TARGET, textStyle, useTheme, type Placement } from "./theme";

type Option<T extends string> = { label: string; value: T };

const INSET = 3;

/** Pick one of two to four. The mark slides to your choice. Stacks before it would cut a word. */
export function Segmented<T extends string>({ label, options, value, onChange, style }: {
  /** Names the group for VoiceOver. */
  label: string; options: readonly Option<T>[]; value: T; onChange: (value: T) => void; style?: Placement;
}) {
  const { colors } = useTheme();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth - GUTTER * 2);
  const longest = Math.max(...options.map(option => option.label.length));
  const stacked = longest * 7.8 * Math.min(fontScale, CONTROL_SCALE) + 18 > (width - INSET * 2) / options.length;
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} onLayout={event => setWidth(event.nativeEvent.layout.width)}
    style={[{ flexDirection: stacked ? "column" : "row", padding: INSET, borderRadius: stacked ? radius.lg : radius.pill, backgroundColor: colors.bgInset }, style]}>
    {stacked ? null : <Thumb index={options.findIndex(option => option.value === value)} count={options.length} />}
    {options.map(option => <Segment key={option.value} label={option.label} checked={option.value === value} stacked={stacked} onPress={() => onChange(option.value)} />)}
  </View>;
}

/** Placed in percent of its own width, so a rotation or a resize never sets it moving. */
function Thumb({ index, count }: { index: number; count: number }) {
  const mark = useMark();
  const place = useSharedValue(index);
  const placed = useAnimatedStyle(() => ({ transform: [{ translateX: `${place.value * 100}%` }] }));
  useEffect(() => {
    place.value = withTiming(index, { duration: motion.duration, easing: Easing.bezier(...motion.easing), reduceMotion: ReduceMotion.System });
  }, [index, place]);
  return <View pointerEvents="none" style={{ position: "absolute", top: INSET, bottom: INSET, left: INSET, right: INSET }}>
    <Animated.View testID="segmented-thumb" style={[mark, { height: "100%", width: `${100 / count}%`, borderRadius: radius.pill }, placed]} />
  </View>;
}

function useMark() {
  const { colors, scheme } = useTheme();
  return { backgroundColor: colors.bgPanel, boxShadow: effects[scheme].shadowSegment };
}

function Segment({ label, checked, stacked, onPress }: { label: string; checked: boolean; stacked: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const mark = useMark();
  const { focusStyle, ...focusEvents } = useControlFocus();
  return <Pressable {...focusEvents} onPress={onPress} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked }}
    style={[{
      flex: stacked ? undefined : 1, minHeight: TARGET, justifyContent: "center", alignItems: stacked ? "flex-start" : "center",
      paddingHorizontal: stacked ? 14 : 8, paddingVertical: 6, borderRadius: stacked ? radius.md : radius.pill,
    }, stacked && checked && mark, focusStyle]}>
    <Text maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle("bodySm"), { fontFamily: sansFont(500), lineHeight: 17, textAlign: stacked ? "left" : "center", color: checked ? colors.fg : colors.fgSecondary }]}>{label}</Text>
  </Pressable>;
}
