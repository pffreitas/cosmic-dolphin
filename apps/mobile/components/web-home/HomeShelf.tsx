import React, { useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ChevronRight } from "lucide-react-native";
import type { FeedItem } from "@cosmic-dolphin/api-client";
import { radius } from "@/constants/theme";
import { Action, Copy } from "./Primitives";
import { homeRow, type HomeRow } from "./data";
import { OpenerText, SourceInitial } from "./FeedItem";
import { Hero, useHero } from "./Hero";
import type { HomeShelfBlock } from "./placement";
import { useWebTheme, webSansFont, webText } from "./theme";

/** iOS's accessibility sizes start above 1.35. There the copy needs the tile's whole width. */
const LARGEST_TEXT = 1.5;
const GAP = 12;

export interface HomeShelfProps {
  block: HomeShelfBlock;
  now?: Date;
  /** Where the strip was left. Virtualized rows forget it when they scroll away. */
  offset?: number;
  onOffset: (x: number) => void;
  onOpen: (card: FeedItem) => void;
  onHeading?: () => void;
  cardRef: (card: FeedItem) => React.RefCallback<View>;
}

export function HomeShelf({ block, now, offset = 0, onOffset, onOpen, onHeading, cardRef }: HomeShelfProps) {
  const { colors } = useWebTheme();
  const { width } = useWindowDimensions();
  // Only the first value counts: a later one would interrupt the reader's own scroll.
  const [start] = useState({ x: offset, y: 0 });
  const topic = block.kind === "topic";
  const tile = (width - 32) * (topic ? 0.8 : 0.68);
  const heading = { fontFamily: webSansFont(600), fontSize: 17, lineHeight: 22, letterSpacing: -0.25, color: colors.fg };
  return <View testID={`home-shelf-${block.topic ?? block.kind}`} style={{ gap: 12, paddingTop: 16, paddingBottom: 20, borderBottomWidth: 1, borderColor: colors.border }}>
    {onHeading ? <Action label={block.title} onPress={onHeading} hitSlop={0} style={{ minHeight: 44, alignSelf: "flex-start", marginLeft: -8, marginVertical: -8, gap: 2 }}>
      <Text style={heading}>{block.title}</Text><ChevronRight size={16} strokeWidth={1.7} color={colors.fgTertiary} />
    </Action> : <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={heading}>{block.title}</Text>
      {block.matchingCount ? <Copy role="meta" style={{ color: colors.fgTertiary }}>{`Based on ${block.matchingCount} saves`}</Copy> : null}
    </View>}
    <ScrollView horizontal accessibilityRole="list" accessibilityLabel={`Browse ${block.title}`} showsHorizontalScrollIndicator={false}
      contentOffset={start} onScroll={event => onOffset(event.nativeEvent.contentOffset.x)} scrollEventThrottle={64}
      snapToInterval={tile + GAP} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}>
      {block.cards.map(card => {
        const row = homeRow(card, now)!;
        return <View key={row.key} style={{ flexShrink: 0, width: tile, borderWidth: 1, borderRadius: radius.lg, borderColor: colors.border, backgroundColor: topic ? colors.bg : colors.bgSubtle }}>
          <Tile row={row} topic={topic} onPress={() => onOpen(card)} controlRef={cardRef(card)} />
        </View>;
      })}
    </ScrollView>
  </View>;
}

function Tile({ row, topic, onPress, controlRef }: { row: HomeRow; topic: boolean; onPress: () => void; controlRef: React.Ref<View> }) {
  const { colors } = useWebTheme();
  const { fontScale } = useWindowDimensions();
  const hero = useHero(row.image);
  const stacked = fontScale >= LARGEST_TEXT;
  const picture = hero.uri ? <View style={{ width: stacked ? "100%" : topic ? "28%" : "32%" }}><Hero uri={hero.uri} onFail={hero.fail} square /></View> : null;
  const opener = topic ? <OpenerText row={row} style={webText("briefSummary")} /> : null;
  const text = row.text.kind === "cosmic" || row.text.kind === "publisher" ? row.text.preview.first : undefined;
  return <Action label={[row.title, topic ? row.opener ?? text : undefined, row.source.label, row.age].filter(Boolean).join(", ")} onPress={onPress} hitSlop={0} controlRef={controlRef}
    style={{ flex: 1, minHeight: 100, flexDirection: "column", alignItems: "stretch", justifyContent: topic ? "flex-start" : "center", gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.lg }}>
    <View style={{ flexDirection: "row", alignItems: topic ? "flex-start" : "center", gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {hero.uri ? null : <SourceInitial label={row.source.label} small />}
          <Copy role="meta" lines={1} style={{ flexShrink: 1, fontFamily: webSansFont(500) }}>{row.source.label}</Copy>
          {row.age ? <><View style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /><Copy role="meta" lines={1} style={{ flexShrink: 0, color: colors.fgTertiary }}>{row.age}</Copy></> : null}
        </View>
        <Text numberOfLines={topic ? undefined : 3} style={[webText(topic ? "title2" : "title3"), { color: colors.fg }]}>{row.title}</Text>
      </View>
      {stacked ? null : picture}
    </View>
    {opener}
    {stacked ? picture : null}
  </Action>;
}
