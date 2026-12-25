import React from "react";
import { Pressable, View } from "react-native";
import { Check, ChevronRight, type LucideIcon } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { Copy } from "./Copy";
import { ICON_STROKE, useTheme } from "./theme";

/** One line in a list that opens or chooses something. */
export function ListRow({ title, detail, icon: Icon, count, chevron = false, selected, indent = false, danger = false, disabled = false, last = false, onPress, ref, testID }: {
  title: string; detail?: string; icon?: LucideIcon; count?: number | string; chevron?: boolean;
  /** Set for a row that can be chosen. The chosen one has a tick. */
  selected?: boolean; indent?: boolean; danger?: boolean; disabled?: boolean;
  /** No line under the last row. */
  last?: boolean; onPress: () => void; ref?: React.Ref<View>; testID?: string;
}) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  const ink = danger ? colors.danger : colors.fgSecondary;
  return <Pressable ref={ref} testID={testID} {...focusEvents} onPress={onPress} disabled={disabled} accessibilityRole="button"
    accessibilityLabel={[title, detail, count].filter(part => part !== undefined && part !== "").join(", ")} accessibilityState={{ disabled, selected }}
    style={[{
      minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.s3, paddingVertical: 10, paddingLeft: indent ? space.s6 : 0,
      borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border, opacity: disabled ? 0.45 : 1,
    }, focusStyle]}>
    {({ pressed }) => <>
    {pressed ? <View style={{ position: "absolute", top: 0, bottom: 0, left: -space.s2, right: -space.s2, borderRadius: radius.sm, backgroundColor: colors.bgInset }} /> : null}
    {Icon ? <Icon size={20} strokeWidth={ICON_STROKE} color={ink} /> : null}
    <View style={{ flex: 1, gap: 2 }}>
      <Copy role="body" tone={danger ? "danger" : "primary"}>{title}</Copy>
      {detail ? <Copy role="meta" tone="tertiary">{detail}</Copy> : null}
    </View>
    {count === undefined ? null : <Copy role="meta" tone="tertiary">{count}</Copy>}
    {selected ? <Check size={18} strokeWidth={2} color={colors.accent} /> : null}
    {chevron ? <ChevronRight size={16} strokeWidth={ICON_STROKE} color={colors.fgTertiary} /> : null}
    </>}
  </Pressable>;
}
