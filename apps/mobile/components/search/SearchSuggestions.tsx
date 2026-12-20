import React from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ChevronRight,
  Clock,
  Folder,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import type {
  SearchFacetItemV2,
  SearchScopeV2,
} from "@cosmic-dolphin/api-client";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { SearchCopy, rememberControlNode } from "./SearchUI";

export const facetLabel = (item: SearchFacetItemV2) =>
  item.path?.join(" / ") || item.label;

export function scopeSummary(
  scope: SearchScopeV2,
  facets?: { collections: SearchFacetItemV2[]; tags: SearchFacetItemV2[] },
): string {
  return activeFilterChips(scope, facets)
    .map((chip) => chip.label)
    .join(" · ");
}

type FilterChip = {
  key: "collectionId" | "tag" | "readStatus" | "dateRange" | "archive";
  label: string;
  next: SearchScopeV2;
};

export function activeFilterChips(
  scope: SearchScopeV2,
  facets?: { collections: SearchFacetItemV2[]; tags: SearchFacetItemV2[] },
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (scope.collectionId) {
    const collection = facets?.collections.find(
      (c) => c.id === scope.collectionId,
    );
    chips.push({
      key: "collectionId",
      label: collection ? facetLabel(collection) : "Selected collection",
      next: { ...scope, collectionId: undefined },
    });
  }
  if (scope.tag) {
    chips.push({
      key: "tag",
      label: facets?.tags.find((t) => t.id === scope.tag)?.label || scope.tag,
      next: { ...scope, tag: undefined },
    });
  }
  if (scope.readStatus !== "all") {
    chips.push({
      key: "readStatus",
      label: scope.readStatus === "read" ? "Read" : "Unread",
      next: { ...scope, readStatus: "all" },
    });
  }
  if (scope.dateRange !== "any") {
    chips.push({
      key: "dateRange",
      label:
        scope.dateRange === "week"
          ? "Past week"
          : scope.dateRange === "month"
            ? "Past month"
            : "Past year",
      next: { ...scope, dateRange: "any" },
    });
  }
  if (scope.archive !== "all") {
    chips.push({
      key: "archive",
      label: scope.archive === "active" ? "Active saves" : "Archived saves",
      next: { ...scope, archive: "all" },
    });
  }
  return chips;
}

export function SearchSuggestions() {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const collections = state.facets.collections.slice(0, 3);
  return (
    <View style={styles.root}>
      {state.recents.length ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text
              accessibilityRole="header"
              style={[textStyle("title3"), { flexShrink: 1, color: colors.fg }]}
            >
              Recent searches
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all recent searches"
              onPress={(event) => {
                rememberControlNode(controller, event);
                void controller.purgeHistory();
              }}
              style={({ pressed }) => [
                styles.compact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Text
                style={[
                  textStyle("bodySm"),
                  { color: colors.accent, fontFamily: "InterSemibold" },
                ]}
              >
                Clear all
              </Text>
            </Pressable>
          </View>
          {state.recents.map((recent, index) => {
            const summary = scopeSummary(recent.intent.scope, state.facets);
            const label = summary
              ? `${recent.intent.query}, ${summary}`
              : recent.intent.query;
            return (
              <View
                key={`${recent.intent.query}:${recent.committedAt}:${index}`}
                style={[styles.row, { borderColor: colors.border }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Search again: ${label}`}
                  onPress={(event) => {
                    rememberControlNode(controller, event);
                    Keyboard.dismiss();
                    controller.replay(recent.intent);
                  }}
                  style={({ pressed }) => [
                    styles.replay,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <Clock color={colors.fgTertiary} size={space.s4} />
                  <View style={styles.replayText}>
                    <Text
                      style={[textStyle("body"), { color: colors.fg }]}
                      numberOfLines={2}
                    >
                      {recent.intent.query}
                    </Text>
                    {summary ? (
                      <Text
                        style={[
                          textStyle("meta"),
                          { color: colors.fgTertiary },
                        ]}
                        numberOfLines={1}
                      >
                        {summary}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove recent search: ${label}`}
                  onPress={(event) => {
                    rememberControlNode(controller, event);
                    void controller.removeHistory(recent.intent);
                  }}
                  style={({ pressed }) => [
                    styles.iconButton,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <X color={colors.fgTertiary} size={space.s4} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <SearchCopy>Search by title, phrase, note or URL.</SearchCopy>
      )}
      {collections.length ? (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[textStyle("title3"), { flexShrink: 1, color: colors.fg }]}
          >
            Search in a collection
          </Text>
          {collections.map((collection) => (
            <Pressable
              key={collection.id}
              accessibilityRole="button"
              accessibilityLabel={`Search in collection: ${facetLabel(collection)}`}
              onPress={(event) => {
                rememberControlNode(controller, event);
                controller.apply({
                  ...state.scope,
                  collectionId: collection.id,
                });
              }}
              style={({ pressed }) => [
                styles.choice,
                {
                  borderColor: colors.border,
                  opacity: pressed ? 0.6 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.choiceSymbol,
                  { backgroundColor: colors.accentSoft },
                ]}
              >
                <Folder color={colors.accent} size={space.s4} />
              </View>
              <Text
                style={[textStyle("body"), { color: colors.fg, flex: 1 }]}
                numberOfLines={2}
              >
                {facetLabel(collection)}
              </Text>
              <ChevronRight color={colors.fgTertiary} size={space.s4} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Brings the 36pt chips up to a 44pt touch target. */
const chipHitSlop = { top: 4, bottom: 4 };

export function SearchFilterBar({
  filtersRef,
  onFilters,
}: {
  filtersRef: React.RefObject<View>;
  onFilters: () => void;
}) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const chips = activeFilterChips(state.scope, state.facets);
  return (
    <View style={styles.chips}>
      <Pressable
        ref={filtersRef}
        accessibilityRole="button"
        accessibilityLabel={
          chips.length ? `Filters, ${chips.length} applied` : "Filters"
        }
        hitSlop={chipHitSlop}
        onPress={onFilters}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: colors.bg,
            borderColor: colors.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <SlidersHorizontal color={colors.fg} size={space.s4} />
        <Text
          style={[
            textStyle("bodySm"),
            { color: colors.fg, fontFamily: "InterSemibold" },
          ]}
        >
          Filters
        </Text>
      </Pressable>
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          accessibilityRole="button"
          accessibilityLabel={`Remove filter: ${chip.label}`}
          hitSlop={chipHitSlop}
          onPress={(event) => {
            rememberControlNode(controller, event);
            controller.apply(chip.next);
          }}
          style={({ pressed }) => [
            styles.chip,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accentBorder,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text
            style={[
              textStyle("bodySm"),
              {
                color: colors.accent,
                flexShrink: 1,
                fontFamily: "InterSemibold",
              },
            ]}
          >
            {chip.label}
          </Text>
          <X color={colors.accent} size={space.s3} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s4, paddingTop: space.s3 },
  section: { gap: space.s2 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s2,
  },
  compact: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: space.s2,
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  replay: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s3,
    minHeight: 56,
    paddingVertical: space.s2,
  },
  replayText: { flex: 1, gap: space.s1, minWidth: 0 },
  iconButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s3,
    minHeight: 56,
    paddingVertical: space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  choiceSymbol: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: {
    marginTop: space.s3,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.s2,
    alignItems: "center",
  },
  chip: {
    maxWidth: "100%",
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    paddingHorizontal: space.s3,
    paddingVertical: space.s1,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
});
