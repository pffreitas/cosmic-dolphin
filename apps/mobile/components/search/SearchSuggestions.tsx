import React from "react";
import { Keyboard, View } from "react-native";
import { Clock, Folder, SlidersHorizontal, X } from "lucide-react-native";
import type {
  SearchFacetItemV2,
  SearchScopeV2,
} from "@cosmic-dolphin/api-client";
import { useNativeSearch } from "@/contexts/SearchContext";
import { space } from "@/constants/theme";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { IconButton } from "@/components/ui/IconButton";
import { ListRow } from "@/components/ui/ListRow";
import { Tag } from "@/components/ui/Tag";
import { TARGET, useTheme } from "@/components/ui/theme";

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

/** Before you search: what you looked for last, and where you could look. */
export function SearchSuggestions() {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const collections = state.facets.collections.slice(0, 3);
  return <View style={{ gap: space.s5, paddingTop: space.s4 }}>
    {state.recents.length ? <View>
      <View style={{ minHeight: TARGET, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: space.s2 }}>
        <Copy role="title3" heading style={{ flexShrink: 1 }}>Recent searches</Copy>
        <Button variant="ghost" size="small" about="recent searches" onPress={() => void controller.purgeHistory()}>Clear all</Button>
      </View>
      {state.recents.map((recent, index) => {
        const { query, scope } = recent.intent;
        const summary = scopeSummary(scope, state.facets);
        return <View key={`${query}:${recent.committedAt}:${index}`} style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: index === state.recents.length - 1 ? 0 : 1, borderColor: colors.border }}>
          <View style={{ flex: 1 }}><ListRow last icon={Clock} title={query} detail={summary || undefined} onPress={() => { Keyboard.dismiss(); controller.replay(recent.intent); }} /></View>
          <IconButton icon={X} label={`Remove recent search: ${[query, summary].filter(Boolean).join(", ")}`} onPress={() => void controller.removeHistory(recent.intent)} />
        </View>;
      })}
    </View> : <Copy tone="secondary">Search by title, phrase, note or URL.</Copy>}
    {collections.length ? <View>
      <Copy role="title3" heading>Search in a collection</Copy>
      {collections.map((collection, index) => <ListRow key={collection.id} icon={Folder} chevron title={facetLabel(collection)} last={index === collections.length - 1}
        onPress={() => controller.apply({ ...state.scope, collectionId: collection.id })} />)}
    </View> : null}
  </View>;
}

/** Opens the filters, and shows the ones in use. */
export function SearchFilterBar({ filtersRef, onFilters }: { filtersRef: React.RefObject<View>; onFilters: () => void }) {
  const { state, controller } = useNativeSearch();
  const chips = activeFilterChips(state.scope, state.facets);
  // A full touch target each, so two lines of filters never share a tap.
  const target = { minHeight: TARGET, maxWidth: "100%", justifyContent: "center" } as const;
  return <View style={{ marginTop: space.s2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.s3 }}>
    <View style={target}><Button ref={filtersRef} size="small" icon={SlidersHorizontal} about={chips.length ? `${chips.length} in use` : undefined} onPress={onFilters}>Filters</Button></View>
    {chips.map(chip => <View key={chip.key} style={target}><Tag variant="accent" onRemove={() => controller.apply(chip.next)}>{chip.label}</Tag></View>)}
  </View>;
}
