import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useColorScheme } from "@/hooks/useColorScheme";
import {
  colors,
  type ColorSchemeName,
  type ColorToken,
} from "@/constants/theme";

/** Set by the header. The parts on it then draw in the night sky's colours, in both themes. */
export const StarfieldHeaderTheme = createContext(false);

type Palette = Record<ColorToken, string>;
const skyColors = (base: Palette): Palette => ({
  ...base,
  bg: base.skyBg,
  bgSubtle: base.skyFieldBg,
  bgPanel: base.skyFieldActiveBg,
  bgInset: base.skyFieldActiveBg,
  fg: base.skyFg,
  fgSecondary: base.skyMuted,
  fgTertiary: base.skyMuted,
  border: base.skyFieldBorder,
  borderStrong: base.skyFieldBorderActive,
  focus: base.skyFg,
  accent: base.skyFg,
  accentFill: base.skyFg,
  accentFg: base.skyBg,
  accentHover: base.skyMuted,
});

/**
 * The Signal palette for the active colour scheme.
 *
 * Dark is a first-class translation, not an inversion, so every surface reads
 * its colours from the same mode — never mix a light literal into a dark
 * surface.
 */
export function useTheme(): { scheme: ColorSchemeName; colors: Palette } {
  const system = useColorScheme() ?? "light";
  const { appearance } = usePreferences();
  const scheme = (
    appearance === "system" ? system : appearance
  ) as ColorSchemeName;
  const inHeader = useContext(StarfieldHeaderTheme);
  useWindowDimensions(); // Fonts are picked by size, so a new text size must draw again.
  return { scheme, colors: inHeader ? skyColors(colors[scheme]) : colors[scheme] };
}

/**
 * Hover does not exist on touch. Signal's row hover (`--cd-bg-subtle`) becomes
 * the pressed background, and filled controls dim instead.
 */
export const PRESSED_OPACITY = 0.7;
