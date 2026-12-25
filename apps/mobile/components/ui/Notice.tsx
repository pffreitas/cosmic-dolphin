import React, { useEffect } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { CircleAlert, CircleCheck, Info, type LucideIcon } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { Button } from "./Button";
import { Copy } from "./Copy";
import { ICON_STROKE, useTheme } from "./theme";

const ICONS = { info: Info, error: CircleAlert, success: CircleCheck };

/** A message that stays where the problem is. Spoken once. */
export function Notice({ children, tone = "info", icon, action, onAction, busy }: {
  children: string; tone?: keyof typeof ICONS; icon?: LucideIcon; busy?: boolean;
} & ({ action: string; onAction: () => void } | { action?: undefined; onAction?: undefined })) {
  const { colors } = useTheme();
  const Icon = icon ?? ICONS[tone];
  useEffect(() => { if (tone !== "info" && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(children); }, [children, tone]);
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.s3, rowGap: space.s2, padding: space.s3, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle }}>
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 190, flexDirection: "row", gap: space.s3 }}>
      <View style={{ marginTop: 3 }}><Icon size={16} strokeWidth={ICON_STROKE} color={tone === "error" ? colors.danger : tone === "success" ? colors.success : colors.fgTertiary} /></View>
      <View style={{ flex: 1 }}><Copy tone={tone === "error" ? "primary" : "secondary"}>{children}</Copy></View>
    </View>
    {action ? <Button size="small" loading={busy} onPress={onAction}>{action}</Button> : null}
  </View>;
}
