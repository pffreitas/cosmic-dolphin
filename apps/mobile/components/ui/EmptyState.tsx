import React from "react";
import { View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { space } from "@/constants/theme";
import { Button } from "./Button";
import { Copy } from "./Copy";
import { ICON_STROKE, useTheme } from "./theme";

/** Says exactly what is empty, and what to do. One action at most. */
export function EmptyState({ icon: Icon, title, description, action, onAction, actionVariant = "primary" }: {
  icon?: LucideIcon; title: string; description: string; actionVariant?: "primary" | "secondary";
} & ({ action: string; onAction: () => void } | { action?: undefined; onAction?: undefined })) {
  const { colors } = useTheme();
  return <View style={{ alignItems: "center", gap: space.s3, paddingVertical: 40, paddingHorizontal: space.s4 }}>
    {Icon ? <Icon size={20} strokeWidth={ICON_STROKE} color={colors.fgTertiary} /> : null}
    <View style={{ gap: 6, maxWidth: 340 }}>
      <Copy role="title3" heading align="center">{title}</Copy>
      <Copy tone="secondary" align="center">{description}</Copy>
    </View>
    {action ? <Button variant={actionVariant} onPress={onAction}>{action}</Button> : null}
  </View>;
}
