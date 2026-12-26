import React from "react";
import { Text, useWindowDimensions } from "react-native";
import { CONTROL_SCALE, sansFont, textStyle, useTheme, type Placement } from "./theme";

export type CopyRole = "display" | "page" | "lead" | "title2" | "title3" | "reader" | "brief" | "body" | "bodySm" | "meta" | "section" | "label";
const TITLES: CopyRole[] = ["display", "page", "lead", "title2", "title3"];
const TONES = { primary: "fg", secondary: "fgSecondary", tertiary: "fgTertiary", accent: "accent", danger: "danger" } as const;

/** All text. A role sets font, size and line height; a tone sets the colour. */
export function Copy({ children, role = "bodySm", tone = "primary", strong = false, lines, heading = role === "display" || role === "page" || role === "section", align, style, testID }: {
  children: React.ReactNode; role?: CopyRole; tone?: keyof typeof TONES;
  /** A name or a fact that stands out inside smaller text. Titles are already heavy. */
  strong?: boolean;
  /** Above 1.3× a title ignores this, so large text never hides one. */
  lines?: number; heading?: boolean; align?: "center"; style?: Placement; testID?: string;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const uncut = fontScale > CONTROL_SCALE && TITLES.includes(role);
  return <Text testID={testID} accessibilityRole={heading ? "header" : undefined} numberOfLines={uncut ? undefined : lines}
    style={[textStyle(role === "brief" ? "briefSummary" : role), role === "section" && { lineHeight: 17 }, strong && { fontFamily: sansFont(500) }, { color: colors[TONES[tone]], textAlign: align }, style]}>{children}</Text>;
}
