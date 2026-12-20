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
  Pressable,
  StyleSheet,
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
import { ChevronRight } from "lucide-react-native";
import { Sheet } from "@/components/ui/Signal";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { globalSearchScope, normalizeSearchQuery } from "@/lib/search-history";
import { withoutMarkdown } from "@/lib/search-excerpt";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  fieldNames,
  evidenceSegments,
  HighlightedText,
  hitDetail,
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
const rowFields: FilterField[] = [
  "collectionId",
  "tag",
  "dateRange",
  "archive",
];
const readOptions: {
  label: string;
  value: NonNullable<SearchScopeV2["readStatus"]>;
}[] = [
  { label: "Any", value: "all" },
  { label: "Unread", value: "unread" },
  { label: "Read", value: "read" },
];
const fixedChoices: Partial<
  Record<FilterField, { label: string; patch: Partial<SearchScopeV2> }[]>
> = {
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
const emptyChoices: readonly SearchFacetItemV2[] = [];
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
  const [focusedRead, setFocusedRead] =
    useState<(typeof readOptions)[number]["value"]>();
  const deferred = useDeferredValue(query.normalize("NFC").toLowerCase());
  const fieldNodes = useRef<Partial<Record<FilterField, View | null>>>({});
  const visible = Boolean(filters);
  useEffect(() => {
    controller.previewFilterCount(filters);
    return () => controller.previewFilterCount();
  }, [controller, filters]);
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
    <View style={{ gap: space.s3 }}>
      {state.filterCount !== undefined ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodySm"), { color: colors.fgSecondary }]}
        >
          {state.filterCount} {state.filterCount === 1 ? "match" : "matches"}{" "}
          for these filters
        </Text>
      ) : null}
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
              {state.intent
                ? `For “${state.intent.query}”`
                : "Choose where to search."}
              {state.intent &&
              normalizeSearchQuery(state.draft) !== state.intent.query
                ? " Your new words stay in the field."
                : ""}
            </Copy>
            <Text
              accessibilityRole="header"
              style={[textStyle("label"), { color: colors.fgSecondary }]}
            >
              Read state
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Read state"
              style={{
                flexDirection: "row",
                gap: space.s1,
                padding: space.s1,
                borderRadius: radius.pill,
                backgroundColor: colors.bgInset,
              }}
            >
              {readOptions.map((option) => {
                const selected = filters.readStatus === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={`Read state: ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() =>
                      setFilters({ ...filters, readStatus: option.value })
                    }
                    onFocus={() => setFocusedRead(option.value)}
                    onBlur={() => setFocusedRead(undefined)}
                    style={({ pressed }) => [
                      {
                        flex: 1,
                        minHeight: 48,
                        alignItems: "center",
                        justifyContent: "center",
                        paddingHorizontal: space.s2,
                        paddingVertical: space.s2,
                        borderRadius: radius.pill,
                        borderWidth: selected ? 1 : 0,
                        borderColor: colors.borderStrong,
                        backgroundColor: selected
                          ? colors.bgPanel
                          : "transparent",
                        opacity: pressed ? 0.7 : 1,
                        outlineWidth: focusedRead === option.value ? 2 : 0,
                        outlineColor: colors.focus,
                        outlineOffset: 2,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        textStyle("bodySm"),
                        {
                          fontFamily: "InterSemibold",
                          color: selected ? colors.fg : colors.fgSecondary,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View>
              {rowFields.map((field) => {
                const selection = value(field);
                return (
                  <Pressable
                    key={field}
                    accessibilityRole="button"
                    accessibilityLabel={`${fields[field]}: ${selection}`}
                    ref={(node) => {
                      fieldNodes.current[field] = node;
                    }}
                    onPress={() => {
                      setSelector(field);
                      setQuery("");
                    }}
                    style={({ pressed }) => [
                      local.choice,
                      {
                        borderColor: colors.border,
                        opacity: pressed ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        textStyle("bodySm"),
                        {
                          color: colors.fg,
                          fontFamily: "InterSemibold",
                          flexShrink: 1,
                        },
                      ]}
                    >
                      {field === "collectionId" ? "Collection" : fields[field]}
                    </Text>
                    <Text
                      style={[
                        textStyle("bodySm"),
                        {
                          color: colors.fgSecondary,
                          flex: 1,
                          textAlign: "right",
                        },
                      ]}
                    >
                      {selection}
                    </Text>
                    <ChevronRight color={colors.fgTertiary} size={space.s4} />
                  </Pressable>
                );
              })}
            </View>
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset filters"
              onPress={() => setFilters(globalSearchScope())}
              style={({ pressed }) => ({
                minHeight: 44,
                justifyContent: "center",
                alignSelf: "flex-start",
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text
                style={[
                  textStyle("bodySm"),
                  { color: colors.accent, fontFamily: "InterSemibold" },
                ]}
              >
                Reset filters
              </Text>
            </Pressable>
          </>
        )
      ) : null}
    </Sheet>
  );
}

export function SearchSheets({
  answer,
  closeAnswer,
  filters,
  setFilters,
  closeFilters,
  closePreview,
  open,
}: {
  answer?: React.ReactNode;
  closeAnswer?: () => void;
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
  const previewIndex =
    preview && preview.origin !== "answer"
      ? state.hits.findIndex(
          (hit) =>
            hit.bookmarkId === preview.bookmarkId &&
            hit.evidence.evidenceToken === preview.token,
        )
      : -1;
  const canPage = previewIndex >= 0 && state.hits.length > 1;
  const showHit = (index: number) => {
    const hit = state.hits[index];
    if (!hit) return;
    void controller.preview(
      hit.bookmarkId,
      hit.title,
      hit.domain,
      hit.evidence,
      "result",
    );
  };
  const citation = preview?.origin === "answer";
  const passage = evidenceSegments(
    preview?.evidence?.text ?? "",
    preview?.evidence?.ranges,
    state.intent?.query,
  );
  const footer = preview ? (
    <View style={{ gap: space.s2 }}>
      {canPage ? (
        <View style={{ flexDirection: "row", gap: space.s2 }}>
          <View style={{ flex: 1 }}>
            <Control
              title="Previous match"
              disabled={previewIndex === 0}
              onPress={() => showHit(previewIndex - 1)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Control
              title="Next match"
              disabled={previewIndex === state.hits.length - 1}
              onPress={() => showHit(previewIndex + 1)}
            />
          </View>
        </View>
      ) : null}
      {preview.phase !== "error" ||
      ["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(preview.error || "") ? (
        <Control
          primary
          title="Open save"
          onPress={() => open(preview.bookmarkId)}
        />
      ) : null}
    </View>
  ) : answer && closeAnswer ? (
    <Control primary title="Back to matches" onPress={closeAnswer} />
  ) : undefined;
  return (
    <>
      <FiltersSheet
        filters={filters}
        setFilters={setFilters}
        closeFilters={closeFilters}
      />
      <Sheet
        title={
          preview
            ? citation
              ? "Original source"
              : canPage
                ? `Match ${previewIndex + 1} of ${state.hits.length}`
                : "Preview match"
            : "Ask your saves"
        }
        visible={!!preview || !!answer}
        closeLabel={preview ? "Close preview" : "Close answer"}
        back={citation}
        onClose={preview ? closePreview : (closeAnswer ?? closePreview)}
        footer={footer}
      >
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
            ) : preview.evidence ? (
              <>
                <Copy>
                  {fieldNames[preview.evidence.field]}
                  {state.offline ? " · cached historical excerpt" : ""}
                </Copy>
                <Text style={[styles.quote, { color: colors.fg }]}>
                  <HighlightedText
                    segments={
                      preview.evidence.field === "generated_summary"
                        ? withoutMarkdown(passage)
                        : passage
                    }
                  />
                </Text>
              </>
            ) : null}
            {previewIndex >= 0 ? (
              <Text style={[textStyle("meta"), { color: colors.fgTertiary }]}>
                {hitDetail(state.hits[previewIndex])}
              </Text>
            ) : null}
          </>
        ) : (
          answer
        )}
      </Sheet>
    </>
  );
}

const local = StyleSheet.create({
  choice: {
    flexDirection: "row",
    gap: space.s2,
    alignItems: "center",
    paddingVertical: space.s3,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
