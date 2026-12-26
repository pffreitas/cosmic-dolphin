import React, { useState } from "react";
import { Image, View } from "react-native";
import { radius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

/** The state belongs to the card, because losing the image also changes what the card draws around it. */
export function useHero(image?: string) {
  const [failed, setFailed] = useState<string>();
  return { uri: image === failed ? undefined : image, fail: () => setFailed(image) };
}

/** Decorative: the headline already names the story. */
export function Hero({ uri, onFail, square, flush, children }: { uri: string; onFail: () => void; square?: boolean; flush?: boolean; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: "100%", aspectRatio: square ? 1 : 16 / 9, borderRadius: flush ? 0 : radius.md, overflow: "hidden", backgroundColor: colors.bgInset }}>
    <Image testID="home-hero" source={{ uri }} onError={onFail} resizeMode="cover" accessible={false} style={{ width: "100%", height: "100%" }} />
    {children}
  </View>;
}
