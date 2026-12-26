import React, { useMemo } from "react";
import {
  PixelRatio,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from "react-native";
import Markdown from "react-native-markdown-display";
import type { BookmarkContent } from "@cosmic-dolphin/api-client";
import { radius, type, type TypeRole } from "@/constants/theme";
import { sansFont, textStyle, useTheme } from "@/components/ui/theme";
import { READING_SIZE } from "@/lib/reading-size";
import { monoFont, serifFont, wholeLines } from "@/constants/fonts";

const READER_LINE = type.reader.lineHeight / type.reader.fontSize;

/** Article text at a size the reader chose. The fonts are cut for each size, so it stays sharp. */
export function readerText(size: number, italic = false): TextStyle {
  return {
    fontFamily: serifFont(size, 400, italic),
    fontWeight: "400" as const,
    // cd-type-allow: the reader's chosen size, which starts at the reader role
    fontSize: size,
    lineHeight: size * (italic ? type.quote.lineHeight / type.quote.fontSize : READER_LINE),
    includeFontPadding: false,
    ...wholeLines,
  };
}
/** A role, grown with the article. `leading` is the line at the default size. */
function grownText(role: TypeRole, size: number, leading?: number): TextStyle {
  const style = textStyle(role);
  const grown = size / READING_SIZE.default;
  // cd-type-allow: reader zoom, from the role's own size
  return { ...style, ...wholeLines, fontSize: style.fontSize! * grown, lineHeight: (leading ?? style.lineHeight!) * grown };
}
function headingText(role: "page" | "title2", size: number): TextStyle {
  const style = grownText(role, size);
  return { ...style, fontFamily: serifFont(style.fontSize!, 600) };
}
/** One item of a list. The mark sits beside its words, on the first line, at every text size. */
function ListItem({ size, number, children }: { size: number; number?: number; children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: "row", gap: 11 }}>
    {number === undefined ? <View style={{ height: readerText(size).lineHeight! * PixelRatio.getFontScale(), justifyContent: "center" }}>
      <View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: colors.fgTertiary }} />
    </View> : <Text style={[readerText(size), { color: colors.fgTertiary, fontVariant: ["tabular-nums"] }]}>{`${number}.`}</Text>}
    <View style={{ flex: 1 }}>{children}</View>
  </View>;
}

/** Cosmic's words about a page, or your own, written in Markdown. */
export function DetailReader({ body, size, onLink }: { body: string; size: number; onLink: (url: string) => void }) {
  const { colors } = useTheme();
  /** Everything in the article grows with its text: headings, quotes, tables, code and gaps. */
  const grown = size / READING_SIZE.default;
  const scale = PixelRatio.getFontScale() * grown;
  const styles = useMemo(
    () => {
    // Sans text in an article keeps the article's line, whatever its size.
    const sansLine = (role: TypeRole) => grownText(role, size, type[role].fontSize * READER_LINE);
    return {
      body: { ...readerText(size), color: colors.fg },
      paragraph: { marginTop: 18.7 * scale, marginBottom: 18.7 * scale },
      heading1: {
        ...readerText(size),
        color: colors.fg,
        marginTop: 0,
        marginBottom: 0,
      },
      heading5: {
        ...readerText(size),
        color: colors.fg,
        marginTop: 0,
        marginBottom: 0,
      },
      heading6: {
        ...readerText(size),
        color: colors.fg,
        marginTop: 0,
        marginBottom: 0,
      },
      heading2: {
        ...headingText("page", size),
        color: colors.fg,
        marginTop: 46.8 * scale,
        marginBottom: 13 * scale,
      },
      heading3: {
        ...headingText("title2", size),
        color: colors.fg,
        marginTop: 32 * scale,
        marginBottom: 9 * scale,
      },
      heading4: {
        ...sansLine("body"),
        fontFamily: sansFont(600),
        color: colors.fg,
        marginTop: 21 * scale,
        marginBottom: 5.6 * scale,
      },
      strong: { color: colors.fg },
      em: { fontStyle: "normal" as const },
      bullet_list: { marginVertical: 19.55 * scale },
      ordered_list: { marginVertical: 19.55 * scale },
      blockquote: {
        ...readerText(type.quote.fontSize * grown, true),
        color: colors.fgSecondary,
        borderLeftWidth: 2,
        borderLeftColor: colors.accentBorder,
        paddingLeft: 23.1,
        marginVertical: 33.6 * scale,
        backgroundColor: colors.bg,
      },
      link: { color: colors.accent, textDecorationLine: "underline" as const },
      hr: {
        height: 1,
        backgroundColor: colors.border,
        marginVertical: 37.4 * scale,
      },
      code_inline: {
        ...textStyle("bodySm"),
        fontFamily: monoFont(),
        backgroundColor: colors.bgInset,
        color: colors.fg,
        borderRadius: radius.xs,
        paddingHorizontal: 4,
      },
      table: { borderWidth: 0, marginVertical: 19.55 * scale },
      tr: {
        borderBottomWidth: 1,
        borderColor: colors.border,
        flexDirection: "row" as const,
      },
      th: {
        ...sansLine("bodySm"),
        fontFamily: sansFont(600),
        paddingHorizontal: 8,
        paddingVertical: 6,
        width: 120 * scale,
      },
      td: {
        ...sansLine("bodySm"),
        fontFamily: sansFont(),
        paddingHorizontal: 8,
        paddingVertical: 6,
        width: 120 * scale,
      },
    };
    },
    [colors, scale, size, grown],
  );
  const collapseBlocks = (children: React.ReactNode) => {
    let previousBottom = 0;
    const blocks = React.Children.toArray(children);
    return blocks.map((child, index) => {
      if (
        !React.isValidElement<{ style?: import("react-native").ViewStyle }>(
          child,
        )
      )
        return child;
      const style = StyleSheet.flatten(child.props.style) ?? {};
      const top =
        typeof style.marginTop === "number"
          ? style.marginTop
          : typeof style.marginVertical === "number"
            ? style.marginVertical
            : 0;
      const bottom =
        typeof style.marginBottom === "number"
          ? style.marginBottom
          : typeof style.marginVertical === "number"
            ? style.marginVertical
            : 0;
      const marginTop =
        index === 0 ? 0 : Math.max(top, previousBottom) - previousBottom;
      previousBottom = bottom;
      return React.cloneElement(child, {
        style: {
          ...style,
          marginTop,
          ...(index === blocks.length - 1 ? { marginBottom: 0 } : {}),
        },
      });
    });
  };
  const code = (node: { key: string; content: string }) => (
    <ScrollView
      key={node.key}
      horizontal
      accessibilityLabel="Article code"
      style={{ marginVertical: 25.5 * scale, backgroundColor: colors.bgInset, borderRadius: radius.md }}
      contentContainerStyle={{ padding: 16 }}
    >
      <Text selectable style={[grownText("bodySm", size, type.reader.lineHeight), { fontFamily: monoFont(), color: colors.fg }]}>
        {node.content.replace(/\n$/, "")}
      </Text>
    </ScrollView>
  );
  return (
    <Markdown
      mergeStyle={false}
      style={styles}
      onLinkPress={(url) => {
        onLink(url);
        return false;
      }}
      rules={{
        // Trim only the outer block margins, as ReaderProse's first/last-child rules do.
        body: (node, children) => (
          <View key={node.key}>{collapseBlocks(children)}</View>
        ),
        blockquote: (node, children, _parents, style) => (
          <View key={node.key} style={style._VIEW_SAFE_blockquote}>
            {collapseBlocks(children)}
          </View>
        ),
        paragraph: (node, children, parents, style) => (
          <View
            key={node.key}
            style={[
              style._VIEW_SAFE_paragraph,
              parents.some((parent) => parent.type === "blockquote") && {
                marginTop: 12.6 * scale, marginBottom: 12.6 * scale,
              },
              parents.some((parent) => parent.type === "list_item") && {
                marginTop: 0, marginBottom: 0,
              },
            ]}
          >
            {children}
          </View>
        ),
        list_item: (node, children, parents) => {
          const list = parents.find((parent) => parent.type === "ordered_list" || parent.type === "bullet_list");
          const first = Number(list?.attributes?.start ?? 1);
          return (
            <View key={node.key} style={{ marginVertical: 3.4 * scale }}>
              <ListItem size={size} number={list?.type === "ordered_list" ? first + node.index : undefined}>{children}</ListItem>
            </View>
          );
        },
        ...Object.fromEntries(
          [1, 2, 3, 4, 5, 6].map((level) => [
            `heading${level}`,
            (
              node: { key: string },
              children: React.ReactNode,
              _parents: unknown,
              style: Record<string, TextStyle>,
            ) => (
              <Text
                key={node.key}
                accessibilityRole="header"
                selectable
                style={style[`heading${level}`]}
              >
                {children}
              </Text>
            ),
          ]),
        ),
        text: (node, _children, parents, _style, inherited) => {
          const sans = parents.some((parent) =>
            ["th", "td", "heading4"].includes(parent.type),
          );
          const bold = parents.some((parent) =>
            ["strong", "heading2", "heading3", "heading4", "th"].includes(
              parent.type,
            ),
          );
          const italic = parents.some((parent) =>
            ["em", "blockquote"].includes(parent.type),
          );
          return (
            <Text
              key={node.key}
              style={[
                inherited,
                {
                  fontFamily: sans
                    ? sansFont(bold ? 600 : 400)
                    : serifFont(
                        inherited.fontSize ?? size,
                        bold ? 600 : 400,
                        italic,
                      ),
                  fontWeight: "400",
                  fontStyle: sans && italic ? "italic" : "normal",
                },
              ]}
            >
              {node.content}
            </Text>
          );
        },
        code_inline: (node, _children, parents, style, inherited) => (
          <Text
            key={node.key}
            style={[
              style.code_inline,
              {
                // cd-type-allow: inline code sits a step under the words around it
                fontSize: (inherited.fontSize ?? size) * 0.86,
                lineHeight: inherited.lineHeight,
                fontWeight: parents.some((parent) => parent.type === "strong")
                  ? "600"
                  : "400",
              },
            ]}
          >
            {node.content}
          </Text>
        ),
        fence: code,
        code_block: code,
        table: (node, children) => (
          <ScrollView
            key={node.key}
            horizontal
            accessibilityLabel="Article table"
            style={{ marginVertical: 21 * scale }}
          >
            <View>{children}</View>
          </ScrollView>
        ),
        textgroup: (node, children, _parent, inherited) => (
          <Text key={node.key} selectable style={inherited.textgroup}>
            {children}
          </Text>
        ),
      }}
    >
      {body}
    </Markdown>
  );
}

/** The words of the page itself, as Cosmic stored them. */
export function SavedText({ blocks, size }: { blocks: BookmarkContent["blocks"]; size: number }) {
  const { colors } = useTheme();
  const prose = [readerText(size), { color: colors.fg }];
  return <>
    {blocks.map(({ kind, text }, index) => kind === "heading" ? <Text key={index} selectable accessibilityRole="header" style={[headingText("title2", size), { color: colors.fg }]}>{text}</Text>
      : kind === "list_item" ? <ListItem key={index} size={size}><Text selectable style={prose}>{text}</Text></ListItem>
        : <Text key={index} selectable style={prose}>{text}</Text>)}
  </>;
}
