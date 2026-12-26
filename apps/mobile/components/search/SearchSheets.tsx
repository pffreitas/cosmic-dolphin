import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, useWindowDimensions, View } from "react-native";
import type { SearchFacetItemV2, SearchScopeV2 } from "@cosmic-dolphin/api-client";
import { useNativeSearch } from "@/contexts/SearchContext";
import { globalSearchScope, normalizeSearchQuery } from "@/lib/search-history";
import { withoutMarkdown } from "@/lib/search-excerpt";
import { space } from "@/constants/theme";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { LARGEST_TEXT, returnFocus } from "@/components/ui/theme";
import { facetLabel } from "./SearchSuggestions";
import { evidenceSegments, fieldNames, HighlightedText, hitDetail, PASSAGE_CHANGED, searchErrorMessage } from "./SearchUI";

type FilterField = "collectionId" | "tag" | "dateRange" | "archive";
const FIELDS: { field: FilterField; title: string; choose: string }[] = [
  { field: "collectionId", title: "Collection", choose: "Choose a collection" },
  { field: "tag", title: "Tag", choose: "Choose a tag" },
  { field: "dateRange", title: "Saved date", choose: "Choose a saved date" },
  { field: "archive", title: "Archive", choose: "Search the archive?" },
];
const READ = [
  { label: "Any", value: "all" },
  { label: "Unread", value: "unread" },
  { label: "Read", value: "read" },
] as const;
type Choice = { id?: string; label: string };
const FIXED: Record<"dateRange" | "archive", Choice[]> = {
  dateRange: [
    { label: "Any time", id: "any" },
    { label: "Past week", id: "week" },
    { label: "Past month", id: "month" },
    { label: "Past year", id: "year" },
  ],
  archive: [
    { label: "Including Archive", id: "all" },
    { label: "Active saves", id: "active" },
    { label: "Archived saves", id: "archived" },
  ],
};
const choice = (item: SearchFacetItemV2): Choice => ({ id: item.id, label: facetLabel(item) });
/** A library can have a thousand tags. Typing finds the rest sooner than scrolling. */
const PAGE = 40;

function FiltersSheet({ filters, setFilters, closeFilters, anchor }: {
  filters?: SearchScopeV2; setFilters: (value?: SearchScopeV2) => void; closeFilters: () => void; anchor?: React.RefObject<View | null>;
}) {
  const { state, controller } = useNativeSearch();
  const large = useWindowDimensions().fontScale >= LARGEST_TEXT;
  const [selector, setSelector] = useState<FilterField>();
  const rows = useRef<Partial<Record<FilterField, View | null>>>({});
  const visible = !!filters;
  useEffect(() => {
    controller.previewFilterCount(filters);
    return () => controller.previewFilterCount();
  }, [controller, filters]);
  useEffect(() => { if (!visible) setSelector(undefined); }, [visible]);
  const { collections, tags, phase, error } = state.facets;
  const choices = (field: FilterField): Choice[] =>
    field === "collectionId" ? [{ label: "All collections" }, ...collections.map(choice)]
      : field === "tag" ? [{ label: "All tags" }, ...tags.map(choice)]
        : FIXED[field];
  const value = (field: FilterField) => choices(field).find(item => item.id === filters?.[field])?.label
    ?? (field === "tag" ? filters?.tag : "Selected collection unavailable");
  const back = () => {
    const from = selector;
    Keyboard.dismiss();
    setSelector(undefined);
    requestAnimationFrame(() => { if (from) returnFocus({ current: rows.current[from] ?? null }); });
  };
  const close = () => { Keyboard.dismiss(); closeFilters(); };
  const problem = phase === "error" ? <Notice tone="error" action="Try again" onAction={() => void controller.loadFacets()}>{`Collections and tags could not be loaded. ${searchErrorMessage(error)}`}</Notice> : null;
  const count = state.filterCount;
  const matches = count === undefined ? null : <View accessibilityLiveRegion="polite"><Copy tone="secondary" align={large ? undefined : "center"}>{`${count} ${count === 1 ? "match" : "matches"} for these filters`}</Copy></View>;
  const open = FIELDS.find(item => item.field === selector);
  return <Sheet title={open?.choose ?? "Filters"} step={selector ?? "filters"} visible={visible} anchor={anchor} onClose={close} onBack={selector ? back : undefined}
    footer={filters && !selector ? <>
      {large ? null : matches}
      <Button variant="primary" onPress={() => { controller.apply(filters); close(); }}>Apply filters</Button>
      <Button variant="ghost" onPress={() => setFilters(globalSearchScope())}>Reset filters</Button>
    </> : undefined}>
    {!filters ? null : selector ? <>
      {selector === "collectionId" || selector === "tag" ? problem : null}
      <Choices key={selector} items={choices(selector)} selected={filters[selector]} loading={phase === "loading" && (selector === "collectionId" || selector === "tag")}
        search={selector === "collectionId" ? "Find a collection" : selector === "tag" ? "Find a tag" : undefined}
        onPick={id => { setFilters({ ...filters, [selector]: id }); back(); }} />
    </> : <>
      {/* In the largest text it would push the filters off the sheet. */}
      {large ? matches : null}
      {state.intent ? <Copy tone="secondary">{`For “${state.intent.query}”${normalizeSearchQuery(state.draft) === state.intent.query ? "" : ". Your new words stay in the field."}`}</Copy> : null}
      <View style={{ gap: space.s2 }}>
        <Copy>Read state</Copy>
        <Segmented label="Read state" options={READ} value={filters.readStatus ?? "all"} onChange={readStatus => setFilters({ ...filters, readStatus })} />
      </View>
      <View>
        {FIELDS.map(({ field, title }, index) => <ListRow key={field} ref={node => { rows.current[field] = node; }} title={title} detail={value(field)} chevron last={index === FIELDS.length - 1} onPress={() => setSelector(field)} />)}
      </View>
      {problem}
    </>}
  </Sheet>;
}

/** One choice out of many. With `search`, a field above narrows them. */
function Choices({ items, selected, search, loading, onPick }: { items: Choice[]; selected?: string; search?: string; loading: boolean; onPick: (id?: string) => void }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const words = useDeferredValue(query.normalize("NFC").trim().toLowerCase());
  const found = useMemo(() => words ? items.filter(item => item.id && item.label.normalize("NFC").toLowerCase().includes(words)) : items, [items, words]);
  const page = found.slice(0, shown);
  return <>
    {search ? <TextField label={search} value={query} onChangeText={text => { setQuery(text); setShown(PAGE); }} autoCapitalize="none" autoCorrect={false} /> : null}
    <View>
      {page.map((item, index) => <ListRow key={item.id ?? ""} title={item.label} selected={item.id === selected} last={index === page.length - 1} onPress={() => onPick(item.id)} />)}
      {loading ? <Skeleton kind="rows" /> : null}
    </View>
    {!found.length && !loading ? <Copy tone="secondary">Nothing matches these words.</Copy> : null}
    {found.length > shown ? <Button onPress={() => setShown(shown + PAGE)}>Show more</Button> : null}
  </>;
}

export function SearchSheets({ answer, closeAnswer, filters, setFilters, closeFilters, closePreview, open, filtersAnchor, anchor }: {
  answer?: React.ReactNode; closeAnswer?: () => void;
  filters?: SearchScopeV2; setFilters: (value?: SearchScopeV2) => void; closeFilters: () => void;
  closePreview: () => void; open: (id: string) => void;
  filtersAnchor?: React.RefObject<View | null>;
  /** The button that opened the passage or the answer. */
  anchor?: React.RefObject<View | null>;
}) {
  const { state, controller } = useNativeSearch();
  const { fontScale } = useWindowDimensions();
  const preview = state.preview;
  const cited = preview?.origin === "answer";
  const index = preview && !cited ? state.hits.findIndex(hit => hit.bookmarkId === preview.bookmarkId && hit.evidence.evidenceToken === preview.token) : -1;
  const pages = index >= 0 && state.hits.length > 1;
  const showHit = (at: number) => {
    const hit = state.hits[at];
    if (hit) void controller.preview(hit.bookmarkId, hit.title, hit.domain, hit.evidence, "result");
  };
  const changed = ["EVIDENCE_CHANGED", "EVIDENCE_EXPIRED"].includes(preview?.error || "");
  const passage = evidenceSegments(preview?.evidence?.text ?? "", preview?.evidence?.ranges, state.intent?.query);
  const beside = fontScale < LARGEST_TEXT;
  const footer = preview ? <>
    {pages ? <View style={{ flexDirection: beside ? "row" : "column", gap: space.s2 }}>
      <Button style={beside ? { flex: 1 } : undefined} disabled={index === 0} onPress={() => showHit(index - 1)}>Previous match</Button>
      <Button style={beside ? { flex: 1 } : undefined} disabled={index === state.hits.length - 1} onPress={() => showHit(index + 1)}>Next match</Button>
    </View> : null}
    {preview.phase !== "error" || changed ? <Button variant="primary" onPress={() => open(preview.bookmarkId)}>Open save</Button> : null}
  </> : undefined;
  return <>
    <FiltersSheet filters={filters} setFilters={setFilters} closeFilters={closeFilters} anchor={filtersAnchor} />
    <Sheet visible={!!preview || !!answer} anchor={anchor} footer={footer} step={preview ? preview.token : "answer"}
      title={!preview ? "Ask your saves" : cited ? "Original source" : pages ? `Match ${index + 1} of ${state.hits.length}` : "Preview match"}
      onBack={cited && answer ? closePreview : undefined}
      onClose={() => { if (preview) closePreview(); closeAnswer?.(); }}>
      {preview ? <>
        <View style={{ gap: space.s1 }}>
          <Copy role="title2" heading>{preview.title}</Copy>
          <Copy role="meta" tone="tertiary">{[preview.domain, index >= 0 ? hitDetail(state.hits[index]) : ""].filter(Boolean).join(" · ")}</Copy>
        </View>
        {preview.phase === "loading" ? <Skeleton kind="text" />
          : preview.phase === "error" ? changed
            ? <Notice action="Refresh results" onAction={() => { controller.closePreview(); controller.retry(); }}>{PASSAGE_CHANGED}</Notice>
            : <Notice tone="error" action="Try again" onAction={() => controller.retryPreview()}>{`This passage could not be loaded. ${searchErrorMessage(preview.error)}`}</Notice>
          : preview.evidence ? <View style={{ gap: space.s2 }}>
            <Copy strong>{fieldNames[preview.evidence.field]}{state.offline ? " · as saved on this phone" : ""}</Copy>
            <Copy role="reader"><HighlightedText segments={preview.evidence.field === "generated_summary" ? withoutMarkdown(passage) : passage} /></Copy>
          </View> : null}
      </> : answer}
    </Sheet>
  </>;
}
