import React from "react";
import { Text, useWindowDimensions } from "react-native";
import { CONTROL_SCALE, textStyle, useTheme, type Placement } from "./theme";

export type CopyRole = "page" | "title2" | "title3" | "reader" | "body" | "bodySm" | "meta" | "section" | "label";
const TONES = { primary: "fg", secondary: "fgSecondary", tertiary: "fgTertiary", accent: "accent", danger: "danger" } as const;

/** All text. A role sets font, size and line height; a tone sets the colour. */
export function Copy({ children, role = "bodySm", tone = "primary", lines, heading = role === "page" || role === "section", align, style, testID }: {
  children: React.ReactNode; role?: CopyRole; tone?: keyof typeof TONES;
  /** Above 1.3× a title ignores this, so large text never hides one. */
  lines?: number; heading?: boolean; align?: "center"; style?: Placement; testID?: string;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const uncut = fontScale > CONTROL_SCALE && (role === "page" || role === "title2" || role === "title3");
  return <Text testID={testID} accessibilityRole={heading ? "header" : undefined} numberOfLines={uncut ? undefined : lines}
    style={[textStyle(role), role === "section" && { lineHeight: 17 }, { color: colors[TONES[tone]], textAlign: align }, style]}>{children}</Text>;
}
