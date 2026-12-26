import React from "react";
import { Pressable, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { radius } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { CONTROL_SCALE, sansFont, TARGET, textStyle, useTheme } from "./theme";

const CROSS = 20;

/** A small fact about a save, or an applied filter. Only the cross is a control. */
export function Tag({ children, variant = "topic", onRemove }: { children: string; variant?: "topic" | "neutral" | "accent"; onRemove?: () => void }) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const ink = variant === "accent" ? colors.accent : colors.fgSecondary;
  return <View style={{
    maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1,
    borderColor: variant === "topic" ? colors.border : "transparent",
    backgroundColor: variant === "accent" ? colors.accentSoft : variant === "neutral" ? colors.bgInset : "transparent",
  }}>
    <Text maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle("label"), { flexShrink: 1, fontFamily: sansFont(500), lineHeight: 15, color: ink }]}>{children}</Text>
    {onRemove ? <Pressable {...focusEvents} onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${children}`} hitSlop={(TARGET - CROSS) / 2}
      style={({ pressed }) => [{ width: CROSS, height: CROSS, marginVertical: -3, marginRight: -5, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: pressed ? colors.bgPanel : "transparent" }, focusStyle]}>
      <X size={12} strokeWidth={2} color={ink} />
    </Pressable> : null}
  </View>;
}
