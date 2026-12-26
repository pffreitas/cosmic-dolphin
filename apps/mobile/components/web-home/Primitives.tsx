import React from "react";
import { Pressable, Text, View, type TextStyle, type ViewStyle } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { radius } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { useWebTheme, webText } from "./theme";

/** Same visible geometry as web; invisible hit slop supplies native touch targets. */
export function Action({ label, icon: Icon, children, onPress, selected, disabled, primary, style, tone, iconSize = 15, controlRef, testID, expanded, hitSlop = 6 }: {
  testID?: string; label: string; icon?: LucideIcon; iconSize?: number; controlRef?: React.Ref<View>; children?: React.ReactNode; onPress?: () => void;
  selected?: boolean; disabled?: boolean; primary?: boolean; style?: ViewStyle; tone?: "like"; expanded?: boolean;
  /** A control that is already 44pt tall in a wrapping row takes 0, so its neighbours' targets never overlap. */
  hitSlop?: number;
}) {
  const { colors } = useWebTheme();
  const foreground = primary ? colors.accentFg : selected && tone === "like" ? colors.like : colors.fgSecondary;
  const { focusStyle, ...focusEvents } = useControlFocus();
  return <Pressable testID={testID} ref={controlRef} {...focusEvents} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: disabled || !onPress, ...(selected === undefined ? {} : { selected }), ...(expanded === undefined ? {} : { expanded }) }}
    disabled={disabled || !onPress} onPress={onPress} hitSlop={hitSlop}
    style={({ pressed }) => [{ minHeight: 32, paddingHorizontal: primary ? 14 : 8,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
      borderRadius: primary ? radius.pill : radius.sm,
      backgroundColor: primary ? colors.accentFill : pressed ? colors.bgInset : "transparent" }, focusStyle, { outlineColor: colors.focus }, style]}>
    {Icon ? <Icon size={iconSize} strokeWidth={1.7} color={foreground} fill={selected && tone === "like" ? foreground : "none"} /> : null}
    {typeof children === "string" || typeof children === "number" ? <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: "InterMedium", fontSize: 12.5, lineHeight: 12.5, fontVariant: ["tabular-nums"], color: foreground }}>{children}</Text> : children}
  </Pressable>;
}
export function Tag({ children }: { children: string }) {
  const { colors } = useWebTheme();
  return <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border }}>
    <Text style={{ fontFamily: "InterMedium", fontSize: 12, lineHeight: 12, color: colors.fgSecondary }}>{children}</Text>
  </View>;
}
export function Copy({ children, role = "bodySm", style, lines, maxFontSizeMultiplier }: { maxFontSizeMultiplier?: number; children: React.ReactNode; role?: Parameters<typeof webText>[0]; style?: TextStyle; lines?: number }) {
  const { colors } = useWebTheme();
  return <Text maxFontSizeMultiplier={maxFontSizeMultiplier} numberOfLines={lines} style={[webText(role), { color: colors.fgSecondary }, style]}>{children}</Text>;
}
