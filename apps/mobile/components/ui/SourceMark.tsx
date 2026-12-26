import React, { useState } from "react";
import { Image, Text, View } from "react-native";
import { identitySlot } from "@/components/home/data";
import { radius } from "@/constants/theme";
import { sansFont, useTheme } from "./theme";

/**
 * A website's letter and identity colours, both taken from its domain and never
 * from the name its page gives, so one site looks the same on every screen.
 * Nothing for an unknown site.
 */
export function useSourceIdentity(domain: string) {
  const { colors } = useTheme();
  const letter = Array.from(domain.trim().replace(/^www\./i, ""))[0]?.toUpperCase();
  if (!letter) return undefined;
  const slot = identitySlot(domain) as 1 | 2 | 3 | 4 | 5;
  return { letter, color: colors[`id${slot}`], background: colors[`id${slot}Bg`] };
}

/** A site, by its icon or first letter. Decoration: the site's name is always written beside it. */
export function SourceMark({ domain, uri, size = 16 }: { domain: string; uri?: string | null; size?: 16 | 22 }) {
  const { colors } = useTheme();
  const identity = useSourceIdentity(domain);
  const [failed, setFailed] = useState<string>();
  const icon = uri && uri !== failed ? uri : undefined;
  return <View testID="source-mark" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
    style={{ width: size, height: size, flexShrink: 0, borderRadius: radius.xs, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: icon ? colors.bgInset : identity?.background ?? colors.bgInset }}>
    {icon ? <Image testID="source-icon" source={{ uri: icon }} onError={() => setFailed(icon)} resizeMode="contain" style={{ width: size, height: size }} />
      // cd-type-allow: a letter drawn as a picture
      : <Text allowFontScaling={false} style={{ fontFamily: sansFont(600), fontSize: size === 16 ? 11 : 12, lineHeight: 16, color: identity?.color }}>{identity?.letter}</Text>}
  </View>;
}
