import React from "react";
import { Platform, Text, useWindowDimensions } from "react-native";
import { wholeLines } from "@/constants/fonts";
import { CONTROL_SCALE, sansFont, textStyle, useTheme, type Placement } from "./theme";

export type CopyRole = "title1" | "page" | "lead" | "title2" | "title3" | "reader" | "body" | "bodySm" | "meta" | "section" | "label";
const TITLES: CopyRole[] = ["title1", "page", "lead", "title2", "title3"];
const TONES = { primary: "fg", secondary: "fgSecondary", tertiary: "fgTertiary", accent: "accent", danger: "danger" } as const;

/** iOS grows its own large titles less than this. Past it, a 32-point title breaks inside words. */
const LARGEST_TITLE = 2;

const ADDRESS = /\S+\.[a-z]{2,}\S*/gi;
/**
 * An address is one long word to iOS, which then breaks it between any two letters. Let it wrap after a dot or a slash.
 * Not in selectable text: a copied address would carry the invisible breaks and no longer open.
 */
const wrappable = (value: React.ReactNode) =>
  typeof value === "string" ? value.replace(ADDRESS, address => address.replace(/[./](?=[\w-])/g, "$&\u200B")) : value;

/** All text. A role sets font, size and line height; a tone sets the colour. */
export function Copy({ children, role = "bodySm", tone = "primary", strong = false, lines, selectable, heading = role === "title1" || role === "page" || role === "section", align, style, testID }: {
  children: React.ReactNode; role?: CopyRole; tone?: keyof typeof TONES;
  /** A name or a fact that stands out inside smaller text. Titles are already heavy. */
  strong?: boolean;
  /** Above 1.3× a title ignores this, so large text never hides one. */
  lines?: number;
  /** For words from an article, so they can be copied. */
  selectable?: boolean; heading?: boolean; align?: "center"; style?: Placement; testID?: string;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const title1 = role === "title1";
  const type = textStyle(role);
  const uncut = fontScale > CONTROL_SCALE && TITLES.includes(role);
  const parts = React.Children.toArray(children);
  const shown = Platform.OS === "ios" && fontScale > LARGEST_TITLE && !selectable ? parts.map(wrappable) : parts;
  const wrapped = shown.some((part, index) => part !== parts[index]);
  // VoiceOver reads the words as they were written.
  const spoken = wrapped && parts.every(part => typeof part === "string" || typeof part === "number") ? parts.join("") : undefined;
  return <Text testID={testID} accessibilityLabel={spoken} selectable={selectable} accessibilityRole={heading ? "header" : undefined} numberOfLines={uncut ? undefined : lines}
    maxFontSizeMultiplier={title1 ? LARGEST_TITLE : undefined} lineBreakStrategyIOS={title1 ? "push-out" : undefined} textBreakStrategy={title1 ? "balanced" : undefined}
    style={[wholeLines, type, title1 && fontScale > LARGEST_TITLE && { letterSpacing: type.letterSpacing! * LARGEST_TITLE / fontScale }, role === "section" && { lineHeight: 17 }, strong && { fontFamily: sansFont(500) }, { color: colors[TONES[tone]], textAlign: align }, style]}>{wrapped ? shown : children}</Text>;
}
