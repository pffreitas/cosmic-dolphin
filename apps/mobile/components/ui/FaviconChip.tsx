import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { identitySlot } from "@/components/home/data";
import { radius } from "@/constants/theme";
import { sansFont, useTheme } from "./theme";

/** A site, by its icon or first letter. Decoration: the site's name is always written beside it. */
export function FaviconChip({ domain, uri }: { domain: string; uri?: string }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const slot = identitySlot(domain) as 1 | 2 | 3 | 4 | 5;
  const icon = uri && !failed;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
    style={{ width: 16, height: 16, borderRadius: radius.xs, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: icon ? colors.bgInset : colors[`id${slot}Bg`] }}>
    {icon ? <Image source={{ uri }} onError={() => setFailed(true)} resizeMode="contain" style={{ width: 16, height: 16 }} />
      // cd-type-allow: a letter drawn as a picture; SourceMark replaces it
      : <Text allowFontScaling={false} style={{ fontFamily: sansFont(600), fontSize: 9, lineHeight: 12, color: colors[`id${slot}`] }}>{domain.replace(/^www\./, "").slice(0, 1).toUpperCase()}</Text>}
  </View>;
}
