import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { identitySlot } from "@/components/home/data";
import { radius } from "@/constants/theme";
import { sansFont, useTheme } from "./theme";

/** A person, by picture or initials. Decoration: the name is always written beside it. */
export function Avatar({ name, uri, size = 28 }: { name: string; uri?: string; size?: 22 | 28 | 64 }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const slot = identitySlot(name) as 1 | 2 | 3 | 4 | 5;
  const initials = name.trim().replace(/^@/, "").split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? "").join("").toUpperCase();
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
    style={{ width: size, height: size, borderRadius: radius.pill, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors[`id${slot}Bg`] }}>
    {uri && !failed ? <Image source={{ uri }} onError={() => setFailed(true)} style={{ width: size, height: size }} />
      // cd-type-allow: initials drawn as a picture, 11 at least
      : <Text allowFontScaling={false} style={{ fontFamily: sansFont(600), fontSize: Math.max(11, Math.round(size * 0.38)), color: colors[`id${slot}`] }}>{initials}</Text>}
  </View>;
}
