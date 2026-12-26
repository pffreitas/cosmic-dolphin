import React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { ChevronDown, ChevronUp, type LucideIcon } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { PRESSED_OPACITY } from "@/hooks/useTheme";
import { CONTROL_SCALE, ICON_STROKE, sansFont, TARGET, textStyle, useTheme, type Placement } from "./theme";

const SMALL = 32;

/** A command with words on it. One primary on a surface, at most. */
export function Button({ children, variant = "secondary", size = "normal", icon: Icon, loading = false, disabled = false, onPress, about, expanded, hint, ref, style, testID }: {
  children: string; variant?: "primary" | "secondary" | "ghost";
  /** `small` looks 32 high and still reacts across a full target. */
  size?: "small" | "normal";
  icon?: LucideIcon; loading?: boolean; disabled?: boolean; onPress: () => void; hint?: string;
  /** What it acts on, spoken after the words. For a command that repeats down a list. */
  about?: string;
  /** Set for a button that opens and closes text below it. Adds the arrow. */
  expanded?: boolean;
  ref?: React.Ref<View>; style?: Placement; testID?: string;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const primary = variant === "primary";
  const small = size === "small";
  const ink = primary ? colors.accentFg : variant === "ghost" ? colors.fgSecondary : colors.fg;
  const off = disabled || loading;
  const Arrow = expanded === undefined ? undefined : expanded ? ChevronUp : ChevronDown;
  return <Pressable ref={ref} testID={testID} {...focusEvents} onPress={onPress} disabled={off}
    accessibilityRole="button" accessibilityLabel={about ? `${children}: ${about}` : children} accessibilityHint={hint} accessibilityState={{ disabled: off, busy: loading, expanded }}
    hitSlop={small ? { top: (TARGET - SMALL) / 2, bottom: (TARGET - SMALL) / 2 } : undefined}
    style={({ pressed }) => [{
      minHeight: small ? SMALL : TARGET, paddingVertical: small ? 5 : space.s2,
      paddingHorizontal: primary ? (small ? 14 : 20) : small ? 10 : space.s4,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: small ? 6 : space.s2,
      borderRadius: primary ? radius.pill : radius.sm, borderWidth: 1,
      borderColor: variant === "secondary" ? colors.borderStrong : "transparent",
      backgroundColor: primary ? colors.accentFill : pressed ? colors.bgInset : variant === "secondary" ? colors.bgPanel : "transparent",
      opacity: disabled && !loading ? 0.45 : pressed && primary ? PRESSED_OPACITY : 1,
    }, focusStyle, style]}>
    {loading ? <ActivityIndicator size="small" color={ink} animating={!reduceMotion} hidesWhenStopped={false} />
      : Icon ? <Icon size={small ? 15 : 17} strokeWidth={ICON_STROKE} color={ink} /> : null}
    <Text maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle(small ? "meta" : "bodySm"), { flexShrink: 1, textAlign: variant === "ghost" ? "left" : "center", fontFamily: sansFont(500), lineHeight: small ? 16 : 17, color: ink }]}>{children}</Text>
    {Arrow ? <Arrow size={14} strokeWidth={ICON_STROKE} color={ink} /> : null}
  </Pressable>;
}
