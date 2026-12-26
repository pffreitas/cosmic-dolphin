import React from "react";
import { View } from "react-native";
import { RotateCw } from "lucide-react-native";
import { KeyPoints } from "@/components/KeyPoints";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { useTheme } from "@/components/ui/theme";
import { radius, space } from "@/constants/theme";
import { DetailProvenance } from "./Provenance";

/** The frame around what Cosmic wrote, or is about to. The finished brief takes the same place. */
export function BriefFrame({ label, meta, children }: { label: string; meta?: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ gap: space.s3, padding: space.s4, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgPanel }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: space.s3 }}>
      <Copy role="meta" tone="secondary" strong>{label}</Copy>
      {meta ? <Copy role="meta" tone="secondary">{meta}</Copy> : null}
    </View>
    {children}
  </View>;
}

/** What Cosmic took from a page, and which page it was. */
export function CosmicBrief({ summary, points, readingTime, site, favicon, source, busy, onRegenerate }: {
  summary?: string; points: string[]; readingTime?: number;
  site: string; favicon?: string | null;
  /** What the brief was written from. Always shown. */
  source: string;
  busy?: boolean; onRegenerate?: () => void;
}) {
  const { colors } = useTheme();
  return <BriefFrame label="Cosmic brief" meta={readingTime ? `${readingTime} min article` : undefined}>
    {summary ? <Copy role="brief" tone="secondary" selectable>{summary}</Copy> : null}
    {points.length ? <View style={{ gap: 10 }}>
      <Copy role="section">Key points</Copy>
      <KeyPoints points={points.map(text => ({ text }))} />
    </View> : null}
    <View style={{ marginTop: space.s1, paddingTop: space.s3, borderTopWidth: 1, borderColor: colors.border, gap: space.s1 }}>
      <DetailProvenance site={site} favicon={favicon} facts={[source]} />
      {onRegenerate ? <Button size="small" variant="ghost" icon={RotateCw} loading={busy} hint="Writes the brief again" style={{ alignSelf: "flex-start", marginLeft: -10, marginBottom: -space.s1 }} onPress={onRegenerate}>Regenerate</Button> : null}
    </View>
  </BriefFrame>;
}
