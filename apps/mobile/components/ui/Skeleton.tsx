import React, { useEffect, useState } from "react";
import { Animated, View, type DimensionValue } from "react-native";
import { radius, space } from "@/constants/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "./theme";

/** The shape of what is loading, spoken once as "Loading". Still when motion is reduced. */
export function Skeleton({ kind = "saves", count = 3 }: { kind?: "saves" | "rows" | "text"; count?: number }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) { opacity.setValue(1); return; }
    const pulse = Animated.loop(Animated.sequence([0.5, 1].map(toValue => Animated.timing(opacity, { toValue, duration: 800, useNativeDriver: true }))));
    pulse.start();
    return () => pulse.stop();
  }, [still, opacity]);
  const bar = (width: DimensionValue, height: number) => <View style={{ width, height, borderRadius: radius.xs, backgroundColor: colors.bgInset }} />;
  const line = { borderBottomWidth: 1, borderColor: colors.border };
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ opacity }}>
    {Array.from({ length: count }, (_, i) =>
      kind === "rows" ? <View key={i} style={[{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.s3 }, line]}>{bar(20, 20)}{bar(`${[44, 58, 36, 50][i % 4]}%`, 13)}</View>
        : kind === "text" ? <View key={i} style={{ paddingVertical: 5 }}>{bar(`${[100, 94, 62][i % 3]}%`, 12)}</View>
          : <View key={i} style={[{ gap: 10, paddingVertical: space.s4 }, line]}>{bar(`${[88, 94, 80][i % 3]}%`, 20)}{bar("96%", 12)}{bar("70%", 12)}{bar("34%", 10)}</View>)}
  </Animated.View>;
}
