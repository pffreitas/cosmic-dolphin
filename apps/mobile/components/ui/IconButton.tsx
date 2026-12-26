import React from "react";
import { Pressable, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { radius } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { ICON_STROKE, TARGET, useTheme, type Placement } from "./theme";

/** A command with only an icon. The label is what VoiceOver reads, so it is required. */
export function IconButton({ icon: Icon, label, onPress, selected, tone, disabled = false, expanded, hint, ref, style, testID }: {
  icon: LucideIcon; label: string; onPress: () => void;
  /** Set for an on and off control. The state is spoken as well as coloured. */
  selected?: boolean; tone?: "like"; disabled?: boolean; expanded?: boolean; hint?: string;
  ref?: React.Ref<View>; style?: Placement; testID?: string;
}) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const ink = selected ? (tone === "like" ? colors.like : colors.accent) : colors.fgSecondary;
  return <Pressable ref={ref} testID={testID} {...focusEvents} onPress={onPress} disabled={disabled}
    accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, selected, expanded }}
    style={[{ width: TARGET, height: TARGET, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.45 : 1 }, style]}>
    {({ pressed }) => <View style={[{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: pressed ? colors.bgInset : "transparent" }, focusStyle]}>
      <Icon size={20} strokeWidth={ICON_STROKE} color={ink} fill={selected && tone === "like" ? ink : "none"} />
    </View>}
  </Pressable>;
}
