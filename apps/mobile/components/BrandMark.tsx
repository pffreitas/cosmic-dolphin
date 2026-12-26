import React from "react";
import { Image, PixelRatio, StyleSheet, Text, View } from "react-native";
import { navigationBrand, space } from "@/constants/theme";
import { textStyle } from "@/constants/fonts";
import { useTheme } from "@/hooks/useTheme";
import { useWebTheme, webSansFont } from "@/components/web-home/theme";

const artwork = require("@/assets/images/brand-mark.png");

/** The flat symbol, on the page or on the contrasting navigation chrome. */
export function NavigationMark({ on = "page", width }: { on?: "page" | "chrome"; width: number }) {
  const { scheme } = useWebTheme();
  return <Image source={(scheme === "dark") === (on === "page") ? require("@/assets/images/navigation-mark-white.png") : require("@/assets/images/navigation-mark-charcoal.png")}
    resizeMode="contain" accessible={false} style={{ width, height: width / navigationBrand.symbolAspectRatio }} />;
}

/** Flat identity-kit navigation lockup, with name-ink centering from Inter 600 metrics. */
export function NavigationBrandSignature() {
  const { colors } = useWebTheme();
  const fontScale = Math.min(PixelRatio.getFontScale(), 1.3);
  return <View style={{ flexDirection: "row", alignItems: "center", gap: navigationBrand.nameGap, flexShrink: 1 }}>
    <NavigationMark width={navigationBrand.symbolWidth} />
    <Text accessible={false} numberOfLines={1} maxFontSizeMultiplier={1.3}
      style={{ flexShrink: 1, fontFamily: webSansFont(navigationBrand.nameWeight), fontSize: navigationBrand.nameSize, lineHeight: navigationBrand.nameLine, color: colors.fg, includeFontPadding: false,
        letterSpacing: navigationBrand.nameTrackingEm * navigationBrand.nameSize * fontScale,
        transform: [{ translateY: navigationBrand.nameOpticalOffsetEm * navigationBrand.nameSize * fontScale }] }}>
      Cosmic Dolphin
    </Text>
  </View>;
}

/** The transparent v0 symbol for compact placements. */
export function BrandMark({
  size = 36,
  title,
}: {
  size?: number;
  title?: string;
}) {
  return (
    <Image
      source={artwork}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={Boolean(title)}
      accessibilityLabel={title}
    />
  );
}

/** A single accessible signature. The name is part of the mark, so it stops growing before it would be cut. */
export function BrandSignature({
  size = 36,
  heading = false,
}: {
  size?: number;
  heading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.signature}
      accessible
      accessibilityRole={heading ? "header" : "image"}
      accessibilityLabel="Cosmic Dolphin"
    >
      <Image
        source={artwork}
        style={{ width: size, height: size }}
        resizeMode="contain"
        accessible={false}
      />
      <Text
        style={[textStyle("bodySm"), styles.name, { color: colors.fg }]}
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        accessible={false}
      >
        Cosmic Dolphin
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  signature: {
    alignSelf: "flex-start",
    flexShrink: 1,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: space.s1,
    paddingVertical: space.s1,
  },
  name: {
    flexShrink: 1,
    fontFamily: "InterSemibold",
  },
});
