import React from "react";
import { View } from "react-native";
import { Copy } from "./Copy";

/** The title of a screen, once. */
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return <View style={{ gap: 4 }}>
    <Copy role="page">{title}</Copy>
    {description ? <Copy tone="secondary">{description}</Copy> : null}
  </View>;
}
