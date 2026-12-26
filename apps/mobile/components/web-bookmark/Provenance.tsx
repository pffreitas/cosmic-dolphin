import React from "react";
import { View } from "react-native";
import { FaviconChip } from "@/components/ui/FaviconChip";
import { Copy } from "@/components/ui/Copy";
import { useTheme } from "@/components/ui/theme";
import { radius } from "@/constants/theme";

/** Where a page came from, then facts about it. A dot goes with the fact after it when the line wraps. */
export function DetailProvenance({ site, favicon, facts }: { site: string; favicon?: string | null; facts: (string | undefined | false)[] }) {
  const { colors } = useTheme();
  const shown = facts.filter((fact): fact is string => !!fact);
  return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 7, rowGap: 4 }}>
    {site ? <View style={{ flexShrink: 1, flexDirection: "row", gap: 7, alignItems: "center" }}>
      <FaviconChip domain={site} uri={favicon ?? undefined} />
      <View style={{ flexShrink: 1 }}><Copy role="meta" strong>{site}</Copy></View>
    </View> : null}
    {shown.map((fact, index) => <View key={fact} style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 7 }}>
      {site || index ? <View accessible={false} style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /> : null}
      <View style={{ flexShrink: 1 }}><Copy role="meta" tone="secondary">{fact}</Copy></View>
    </View>)}
  </View>;
}
