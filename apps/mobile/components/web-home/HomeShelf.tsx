import React, { useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Check, ChevronRight } from "lucide-react-native";
import type { FeedItem } from "@cosmic-dolphin/api-client";
import { radius } from "@/constants/theme";
import { Action, Copy } from "./Primitives";
import { homeRow, identitySlot, type HomeRow } from "./data";
import { OpenerText, SourceInitial } from "./FeedItem";
import { Hero, useHero } from "./Hero";
import { RESUME_TITLE, type HomeShelfBlock, type ResumeProgress } from "./placement";
import { useWebTheme, webSansFont, webSerifFont, webText } from "./theme";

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
  const tile = (width - 32) * (topic ? 0.8 : 0.62);
  const heading = { fontFamily: webSansFont(600), fontSize: 17, lineHeight: 22, letterSpacing: -0.25, color: colors.fg };
  const resumed = block.cards.filter(card => block.progress?.has(card.bookmark!.id)).length;
  const newest = block.cards.length - resumed;
  // Removals can hide every card in progress before the list is read again.
  const title = resumed ? RESUME_TITLE : block.title;
  const subline = resumed ? `${resumed} in progress${newest ? ` · ${newest} newest` : ""}` : block.matchingCount ? `Based on ${block.matchingCount} saves` : undefined;
  return <View testID={`home-shelf-${block.topic ?? block.kind}`} style={{ gap: 12, paddingTop: 16, paddingBottom: 20, borderBottomWidth: 1, borderColor: colors.border }}>
    <View style={{ gap: 2 }}>
      {onHeading ? <Action label={title} onPress={onHeading} hitSlop={0} style={{ minHeight: 44, alignSelf: "flex-start", marginLeft: -8, marginVertical: -8, gap: 2 }}>
        <Text style={heading}>{title}</Text><ChevronRight size={16} strokeWidth={1.7} color={colors.fgTertiary} />
      </Action> : <Text accessibilityRole="header" style={heading}>{title}</Text>}
      {subline ? <Copy role="meta" style={{ color: colors.fgTertiary }}>{subline}</Copy> : null}
    </View>
    <ScrollView horizontal accessibilityRole="list" accessibilityLabel={`Browse ${title}`} showsHorizontalScrollIndicator={false}
      contentOffset={start} onScroll={event => onOffset(event.nativeEvent.contentOffset.x)} scrollEventThrottle={64}
      snapToInterval={tile + GAP} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}>
      {block.cards.map(card => {
        const row = homeRow(card, now)!;
        const open = () => onOpen(card);
        return <View key={row.key} style={{ flexShrink: 0, width: tile, borderWidth: 1, borderRadius: radius.lg, borderColor: colors.border, backgroundColor: colors.bg, overflow: topic ? undefined : "hidden" }}>
          {topic ? <Tile row={row} onPress={open} controlRef={cardRef(card)} />
            : <PictureTile row={row} card={card} progress={block.progress?.get(card.bookmark!.id)} now={now} onPress={open} controlRef={cardRef(card)} />}
        </View>;
      })}
    </ScrollView>
  </View>;
}

const DAY = 86400000;

/** What a recent card says under its title: progress, Read, or how long it takes. */
function status(card: FeedItem, row: HomeRow, progress: ResumeProgress | undefined, now = new Date()) {
  if (progress) return { text: progress.minutesLeft ? `${progress.minutesLeft} min left · ${progress.percent}% read` : `${progress.percent}% read` };
  if (row.text.kind === "failed" || row.text.kind === "private") return { plain: true };
  const bookmark = card.bookmark!;
  if (bookmark.readAt || bookmark.isRead) return { read: true };
  const minutes = bookmark.metadata?.readingTime;
  return { text: minutes ? `${minutes} min read` : undefined, isNew: now.getTime() - new Date(bookmark.createdAt).getTime() < DAY };
}

/** Picture first: the server's hero, or the source's colour, initial and name. */
function PictureTile({ row, card, progress, now, onPress, controlRef }: { row: HomeRow; card: FeedItem; progress?: ResumeProgress; now?: Date; onPress: () => void; controlRef: React.Ref<View> }) {
  const { colors } = useWebTheme();
  const { fontScale } = useWindowDimensions();
  const said = status(card, row, progress, now);
  const hero = useHero(said.plain ? undefined : row.image);
  const unclamped = fontScale >= LARGEST_TEXT;
  const identity = `id${identitySlot(row.source.label)}` as "id1" | "id2" | "id3" | "id4" | "id5";
  const pill = (label: string, tone: "new" | "read") => <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, borderRadius: radius.pill,
    borderColor: tone === "new" ? colors.hlLine : colors.border, backgroundColor: tone === "new" ? colors.hlBg : colors.bgSubtle }}>
    {tone === "read" ? <Check size={12} strokeWidth={2} color={colors.fgSecondary} /> : null}
    <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: webSansFont(500), fontSize: 12, lineHeight: 12, color: tone === "new" ? colors.fg : colors.fgSecondary }}>{label}</Text>
  </View>;
  const label = [row.title, row.source.label, row.age, said.isNew ? "New" : undefined, said.read ? "Read" : said.text].filter(Boolean).join(", ");
  return <Action label={label} onPress={onPress} hitSlop={0} controlRef={controlRef}
    style={{ flex: 1, minHeight: 0, paddingHorizontal: 0, flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", gap: 0, borderRadius: radius.lg }}>
    {hero.uri ? <Hero uri={hero.uri} onFail={hero.fail} flush>
      {said.isNew ? <View style={{ position: "absolute", left: 8, top: 8 }}>{pill("New", "new")}</View> : null}
    </Hero> : <View testID="home-hero-fallback" style={{ width: "100%", aspectRatio: 16 / 9, justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors[`${identity}Bg`] }}>
      <Text allowFontScaling={false} style={{ fontFamily: webSerifFont(44, 600), fontSize: 44, lineHeight: 48, opacity: 0.9, color: colors[identity] }}>{Array.from(row.source.label)[0]?.toUpperCase()}</Text>
      <Text numberOfLines={unclamped ? undefined : 1} style={{ fontFamily: webSansFont(600), fontSize: 13, lineHeight: 16, color: colors[identity] }}>{row.source.label}</Text>
    </View>}
    {progress ? <View style={{ height: 4, backgroundColor: colors.bgInset }}><View style={{ height: 4, width: `${progress.percent}%`, backgroundColor: colors.accent }} /></View> : null}
    <View style={{ flex: 1, gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: unclamped ? "wrap" : "nowrap", alignItems: "center", gap: 6 }}>
        <Copy role="meta" lines={unclamped ? undefined : 1} style={{ flexShrink: 1, fontFamily: webSansFont(500) }}>{row.source.label}</Copy>
        {row.age ? <><View style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /><Copy role="meta" lines={unclamped ? undefined : 1} style={{ flexShrink: 0, color: colors.fgTertiary }}>{row.age}</Copy></> : null}
      </View>
      <Text numberOfLines={unclamped ? undefined : 2} style={[webText("title3"), { color: colors.fg }]}>{row.title}</Text>
      {said.read || said.text || said.isNew && !hero.uri ? <View style={{ marginTop: "auto", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        {said.read ? pill("Read", "read") : said.text ? <Copy role="meta" style={{ color: colors.fgTertiary }}>{said.text}</Copy> : null}
        {said.isNew && !hero.uri ? pill("New", "new") : null}
      </View> : null}
    </View>
  </Action>;
}

function Tile({ row, onPress, controlRef }: { row: HomeRow; onPress: () => void; controlRef: React.Ref<View> }) {
  const { colors } = useWebTheme();
  const { fontScale } = useWindowDimensions();
  const hero = useHero(row.image);
  const stacked = fontScale >= LARGEST_TEXT;
  const picture = hero.uri ? <View style={{ width: stacked ? "100%" : "28%" }}><Hero uri={hero.uri} onFail={hero.fail} square /></View> : null;
  const text = row.text.kind === "cosmic" || row.text.kind === "publisher" ? row.text.preview.first : undefined;
  return <Action label={[row.title, row.opener ?? text, row.source.label, row.age].filter(Boolean).join(", ")} onPress={onPress} hitSlop={0} controlRef={controlRef}
    style={{ flex: 1, minHeight: 100, flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.lg }}>
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {hero.uri ? null : <SourceInitial label={row.source.label} small />}
          <Copy role="meta" lines={1} style={{ flexShrink: 1, fontFamily: webSansFont(500) }}>{row.source.label}</Copy>
          {row.age ? <><View style={{ width: 3, height: 3, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} /><Copy role="meta" lines={1} style={{ flexShrink: 0, color: colors.fgTertiary }}>{row.age}</Copy></> : null}
        </View>
        <Text style={[webText("title2"), { color: colors.fg }]}>{row.title}</Text>
      </View>
      {stacked ? null : picture}
    </View>
    <OpenerText row={row} style={webText("briefSummary")} />
    {stacked ? picture : null}
  </Action>;
}
