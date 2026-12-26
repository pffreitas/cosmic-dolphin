import React from "react";
import { useWindowDimensions, View } from "react-native";
import { radius } from "@/constants/theme";
import { Copy } from "./ui/Copy";
import { textStyle, useTheme } from "./ui/theme";

/** The points Cosmic took from an article or a digest. A term leads its point. */
export function KeyPoints({ points }: { points: { term?: string; text: string }[] }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const line = (textStyle("body").lineHeight ?? 25) * fontScale;
  return <View style={{ gap: 11 }}>
    {points.map((point, index) => <View key={index} style={{ flexDirection: "row", gap: 11 }}>
      <View style={{ height: line, justifyContent: "center" }}><View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /></View>
      <View style={{ flex: 1 }}><Copy role="body" tone="secondary" selectable>{point.term ? <Copy role="body" strong selectable>{`${point.term} `}</Copy> : null}{point.text}</Copy></View>
    </View>)}
  </View>;
}
