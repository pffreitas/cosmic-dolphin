import React, {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  FlatList,
  Keyboard,
  Text,
  TextInput,
  View,
  findNodeHandle,
  useWindowDimensions,
} from "react-native";
import type {
  SearchFacetItemV2,
  SearchScopeV2,
} from "@cosmic-dolphin/api-client";
import { Sheet } from "@/components/ui/Signal";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { globalSearchScope } from "@/lib/search-history";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  fieldNames,
  searchStyles as styles,
  searchErrorMessage,
} from "./SearchUI";

type FilterField =
  | "collectionId"
  | "tag"
  | "readStatus"
  | "dateRange"
  | "archive";
const fields: Record<FilterField, string> = {
  collectionId: "Collection or topic",
  tag: "Tag",
  readStatus: "Read state",
  dateRange: "Saved date",
  archive: "Archive",
};
const fixedChoices: Partial<
  Record<FilterField, { label: string; patch: Partial<SearchScopeV2> }[]>
> = {
  readStatus: [
    { label: "Any read state", patch: { readStatus: "all" } },
    { label: "Unread", patch: { readStatus: "unread" } },
    { label: "Read", patch: { readStatus: "read" } },
  ],
  dateRange: [
    { label: "Any time", patch: { dateRange: "any" } },
    { label: "Past week", patch: { dateRange: "week" } },
    { label: "Past month", patch: { dateRange: "month" } },
    { label: "Past year", patch: { dateRange: "year" } },
  ],
  archive: [
    { label: "Including Archive", patch: { archive: "all" } },
    { label: "Active saves", patch: { archive: "active" } },
    { label: "Archived saves", patch: { archive: "archived" } },
  ],
};
const choiceLabel = (item: SearchFacetItemV2) =>
  item.path?.join(" / ") || item.label;
const emptyChoices:readonly SearchFacetItemV2[]=[];
function FiltersSheet({
  filters,
  setFilters,
  closeFilters,
}: {
  filters?: SearchScopeV2;
  setFilters: (value?: SearchScopeV2) => void;
  closeFilters: () => void;
}) {
  const { state, controller } = useNativeSearch(),
    { colors } = useTheme(),
    dimensions = useWindowDimensions();
  const [selector, setSelector] = useState<FilterField>(),
    [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.normalize("NFC").toLowerCase());
  const fieldNodes = useRef<Partial<Record<FilterField, View | null>>>({});
  const visible=Boolean(filters);
  useEffect(() => {
    if (!visible) {
      setSelector(undefined);
      setQuery("");
    }
  }, [visible]);
  const vocabulary =
    selector === "collectionId"
      ? state.facets.collections
      : selector === "tag"
        ? state.facets.tags
        : emptyChoices;
  const matches = useMemo(
    () =>
      deferred
        ? vocabulary.filter((item) =>
            choiceLabel(item).normalize("NFC").toLowerCase().includes(deferred),
          )
        : vocabulary,
    [vocabulary, deferred],
  );
  const value = (field: FilterField) => {
    if (!filters) return "";
    if (field === "collectionId")
      return filters.collectionId
        ? choiceLabel(
            state.facets.collections.find(
              (item) => item.id === filters.collectionId,
            ) || {
              id: filters.collectionId,
              label: "Selected collection unavailable",
            },
          )
        : "All collections";
    if (field === "tag")
      return filters.tag
        ? state.facets.tags.find((item) => item.id === filters.tag)?.label ||
            filters.tag
        : "All tags";
    return (
      fixedChoices[field]?.find(
        (choice) => choice.patch[field] === filters[field],
      )?.label || ""
    );
  };
  const backToFilters = () => {
    const field = selector;
    Keyboard.dismiss();
    setSelector(undefined);
    setQuery("");
    requestAnimationFrame(() => {
      const node = field && findNodeHandle(fieldNodes.current[field] || null);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    });
  };
  const choose = (patch: Partial<SearchScopeV2>) => {
    if (filters) setFilters({ ...filters, ...patch });
    backToFilters();
  };
  const large = selector === "collectionId" || selector === "tag";
  const footer = filters ? (
    <View style={{ flexDirection: "row", gap: space.s2 }}>
      <View style={{ flex: 1 }}>
        <Control
          title="Apply filters"
          primary
            disabled={false}
          onPress={() => {
            Keyboard.dismiss();
            controller.apply(filters);
            closeFilters();
          }}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Control
          title="Cancel"
          onPress={() => {
            Keyboard.dismiss();
            closeFilters();
          }}
        />
      </View>
    </View>
  ) : undefined;
  return (
    <Sheet
      title={
        selector ? `Choose ${fields[selector].toLowerCase()}` : "Search filters"
      }
      visible={!!filters}
      onClose={selector ? backToFilters : closeFilters}
      closeLabel={selector ? "Back to filters" : "Close dialog"}
      back={!!selector}
      scrollable={!large}
      footer={footer}
    >
      {filters ? (
        selector ? (
          large ? (
            <>
              <Copy>
                {selector === "tag" ? "Search tags" : "Search collections"}
              </Copy>
              <TextInput
                accessibilityLabel={
                  selector === "tag" ? "Search tags" : "Search collections"
                }
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={
                  selector === "tag"
                    ? "Find a tag"
                    : "Find a collection or topic"
                }
              placeholderTextColor={colors.fgSecondary}
                style={[
                  textStyle("body"),
                  {
                    minHeight: 48,
                    padding: space.s3,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    borderRadius: radius.sm,
                    color: colors.fg,
                    backgroundColor: colors.bgPanel,
                  },
                ]}
              />
              <FlatList
                data={matches}
                keyExtractor={(item) => item.id}
                initialNumToRender={12}
                maxToRenderPerBatch={12}
                windowSize={5}
                keyboardShouldPersistTaps="handled"
                style={{ height: dimensions.height * 0.36, flexShrink: 1 }}
                contentContainerStyle={{ gap: space.s2 }}
                ListHeaderComponent={
                  <>
                    <Copy>Current: {value(selector)}</Copy>
                    <Control
                      title={
                        selector === "tag" ? "All tags" : "All collections"
                      }
                      onPress={() =>
                        choose(
                          selector === "tag"
                            ? { tag: undefined }
                            : { collectionId: undefined },
                        )
                      }
                    />
                    {state.facets.phase === "error" ? (
                      <Control
                        title="Retry filter choices"
                        onPress={() => void controller.loadFacets()}
                      />
                    ) : null}
                  </>
                }
                ListEmptyComponent={
                  <Copy>
                    {state.facets.phase === "loading"
                      ? "Loading all your choices…"
                      : state.facets.phase === "error"
                        ? `Choices could not be loaded. ${searchErrorMessage(state.facets.error)}`
                        : "No choices match these words."}
                  </Copy>
                }
                renderItem={({ item }) => (
                  <Control
                    title={`${choiceLabel(item)}${filters[selector] === item.id ? " · selected" : ""}`}
                    onPress={() =>
                      choose(
                        selector === "tag"
                          ? { tag: item.id }
                          : { collectionId: item.id },
                      )
                    }
                  />
                )}
              />
            </>
          ) : (
            <>
              {fixedChoices[selector]?.map((choice) => (
                <Control
                  key={choice.label}
                  title={`${choice.label}${choice.patch[selector] === filters[selector] ? " · selected" : ""}`}
                  onPress={() => choose(choice.patch)}
                />
              ))}
            </>
          )
        ) : (
          <>
            <Copy>
              Apply filters to{" "}
              {state.intent ? `“${state.intent.query}”` : "your next search"}.
              Your unsent words stay in the field.
            </Copy>
            {(Object.keys(fields) as FilterField[]).map((field) => (
              <Control
                key={field}
                title={`${fields[field]}: ${value(field)}`}
                buttonRef={(node) => {
                  fieldNodes.current[field] = node;
                }}
                onPress={() => {
                  setSelector(field);
                  setQuery("");
                }}
              />
            ))}
            {state.facets.phase === "loading" ? (
              <Copy>Loading all your choices…</Copy>
            ) : null}
            {state.facets.phase === "error" ? (
              <>
                <Copy>
                  Choices could not be loaded.{" "}
                  {searchErrorMessage(state.facets.error)}
                </Copy>
                <Control
                  title="Retry filter choices"
                  onPress={() => void controller.loadFacets()}
                />
              </>
            ) : null}
            <Control
              title="Reset filters"
              onPress={() => setFilters(globalSearchScope())}
            />
          </>
        )
      ) : null}
    </Sheet>
  );
}

export function SearchSheets({
  filters,
  setFilters,
  closeFilters,
  closePreview,
  open,
}: {
  filters?: SearchScopeV2;
  setFilters: (value?: SearchScopeV2) => void;
  closeFilters: () => void;
  closePreview: () => void;
  open: (id: string) => void;
}) {
  const { state, controller } = useNativeSearch();
  const { colors } = useTheme();
  const preview = state.preview;
  const refresh = () => {
    controller.closePreview();
    controller.retry();
  };
  return (
    <>
      <FiltersSheet
        filters={filters}
        setFilters={setFilters}
        closeFilters={closeFilters}
      />
      <Sheet title="Preview match" visible={!!preview} onClose={closePreview}>
        {preview ? (
          <>
            <Text style={[styles.title, { color: colors.fg }]}>
              {preview.title}
            </Text>
            <Copy>{preview.domain}</Copy>
            {preview.phase === "loading" ? (
              <Copy>Checking this exact passage…</Copy>
            ) : preview.phase === "error" ? (
              <>
                <Copy>
                  {["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(
                    preview.error || "",
                  )
                    ? "This passage has changed. Refresh results to inspect current evidence."
                    : searchErrorMessage(preview.error)}
                </Copy>
                {["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(
                  preview.error || "",
                ) ? (
                  <Control title="Refresh results" onPress={refresh} />
                ) : (
                  <Control
                    title="Retry preview"
                    onPress={() => controller.retryPreview()}
                  />
                )}
              </>
            ) : (
              <>
                <Copy>
                  {fieldNames[preview.evidence!.field]}
                  {state.offline ? " · cached historical excerpt" : ""}
                </Copy>
                <Text style={[styles.quote, { color: colors.fg }]}>
                  {preview.evidence!.text}
                </Text>
                <Copy>Open save enters the reader normally.</Copy>
              </>
            )}
            {preview.phase !== "error" ||
            ["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(preview.error || "") ? (
              <Control
                title="Open save"
                onPress={() => open(preview.bookmarkId)}
              />
            ) : null}
            <Control title="Close preview" onPress={closePreview} />
          </>
        ) : null}
      </Sheet>
    </>
  );
}
