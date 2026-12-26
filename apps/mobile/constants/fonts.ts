import { PixelRatio, Platform, type TextStyle } from "react-native";
import detailInstances from "@/assets/fonts/web-detail-fonts.json";
import serifInstances from "@/assets/fonts/web-home-fonts.json";
import { type, type TypeRole } from "@/constants/theme";

/** The sizes our serif is cut for. Each cut stays sharp near its own size. */
const serifCuts = serifInstances.instances.map((instance) => instance.opticalSize);

/** Inter, by weight. Each weight is a font file of its own. */
export const sansFont = (weight: 400 | 500 | 600 = 400) =>
  weight === 600 ? "InterSemibold" : weight === 500 ? "InterMedium" : "Inter";
/** A role from the type scale, as a React Native style. */
export function textStyle(role: TypeRole): TextStyle {
  const { family, fontWeight, ...style } = type[role];
  const weight = Number(fontWeight);
  const fontScale = PixelRatio.getFontScale();
  const opticalSize = serifCuts.reduce(
    (best, size) =>
      Math.abs(size - style.fontSize * fontScale) <
      Math.abs(best - style.fontSize * fontScale)
        ? size
        : best,
    17,
  );
  return {
    ...style,
    includeFontPadding: false,
    // iOS scales fontSize/lineHeight automatically, but tracking stays in points.
    ...("letterSpacing" in style && Platform.OS === "ios"
      ? { letterSpacing: style.letterSpacing * fontScale }
      : {}),
    // Core Text places these optical cuts above the browser line box.
    // Move glyphs only; preserve the measured line height and surrounding gaps.
    ...(Platform.OS === "ios" &&
    (role === "edition" ||
      role === "lead" ||
      role === "display" ||
      role === "title1")
      ? {
          transform: [
            {
              translateY:
                (role === "display" ? 5 : role === "title1" ? 4 : 3) *
                fontScale,
            },
          ],
        }
      : {}),
    fontFamily:
      family === "serif"
        ? weight >= 600 &&
          [16, 17, 19, 20, 26, 28, 32, 34].includes(style.fontSize)
          ? `CosmicReading${opticalSize}`
          : weight >= 600
            ? "SourceSerifSemibold"
            : "SourceSerif"
        : family === "mono"
          ? "SpaceMono"
          : sansFont(weight >= 600 ? 600 : weight >= 500 ? 500 : 400),
    fontWeight: "400",
  };
}

/** Our serif at a size, in the cut closest to it. */
export function serifFont(
  size: number,
  weight: 400 | 600 = 400,
  italic = false,
) {
  const scaled = size * PixelRatio.getFontScale();
  const nearest = (cuts: number[]) =>
    cuts.reduce(
      (best, cut) =>
        Math.abs(cut - scaled) < Math.abs(best - scaled) ? cut : best,
      cuts[0],
    );
  if (weight === 600 && italic)
    return `CosmicBoldItalic${nearest(detailInstances.instances.filter((instance) => instance.weightAxis === 600 && instance.italic).map((instance) => instance.opticalSize))}`;
  if (weight === 600) return `CosmicReading${nearest(serifCuts)}`;
  return `Cosmic${italic ? "Italic" : "Prose"}${nearest(italic ? [17, 21, 23, 28] : [17, 23])}`;
}
/** The web's mono falls back to the phone's own on Apple devices, so this does too. */
export const monoFont = () =>
  Platform.OS === "ios" ? "Menlo" : "SpaceMono";
