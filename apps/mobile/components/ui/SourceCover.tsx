import React from "react";
import { Text, View } from "react-native";
import { serifFont, tailRoom } from "@/constants/fonts";
import { useSourceIdentity } from "./SourceMark";
import { CONTROL_SCALE, sansFont, textStyle, useTheme } from "./theme";

/**
 * Stands where a save's picture is missing or would not load, and fills the box
 * it is put in. A tile passes the source's `name`; a small thumbnail shows only
 * the letter. Decoration: the save's title and source are written elsewhere.
 */
export function SourceCover({ domain, name }: { domain: string; name?: string }) {
  const { colors } = useTheme();
  const identity = useSourceIdentity(domain);
  const size = name ? 44 : 24;
  return <View testID="source-cover" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
    style={{ width: "100%", height: "100%", justifyContent: name ? "space-between" : "center", alignItems: name ? "flex-start" : "center", paddingHorizontal: name ? 14 : 0, paddingVertical: name ? 12 : 0, backgroundColor: identity?.background ?? colors.bgInset }}>
    {/* cd-type-allow: the cover's letter, drawn as a picture */}
    {identity ? <Text allowFontScaling={false} style={{ fontFamily: serifFont(size, 600), fontSize: size, lineHeight: size + 4, color: identity.color, ...tailRoom(size, size + 4) }}>{identity.letter}</Text> : null}
    {identity && name ? <Text numberOfLines={1} maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle("section"), { fontFamily: sansFont(600), lineHeight: 16, color: identity.color }]}>{name}</Text> : null}
  </View>;
}
