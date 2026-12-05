import React from "react";
import { Text } from "react-native";
import type { SearchScopeV2 } from "@cosmic-dolphin/api-client";
import { Sheet } from "@/components/ui/Signal";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/hooks/useTheme";
import { globalSearchScope } from "@/lib/search-history";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  fieldNames,
  searchStyles as styles,
  searchErrorMessage,
} from "./SearchUI";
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
      <Sheet title="Search filters" visible={!!filters} onClose={closeFilters}>
        {filters ? (
          <>
            <Copy>
              Apply filters to{" "}
              {state.intent ? `“${state.intent.query}”` : "your next search"}.
              Your unsent words stay in the field.
            </Copy>
            <Copy heading>Collection or topic</Copy>
            <Control
              title={`All collections${!filters.collectionId ? " · selected" : ""}`}
              onPress={() =>
                setFilters({ ...filters, collectionId: undefined })
              }
            />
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
            {state.facets.collections.map((c) => (
              <Control
                key={c.id}
                title={`${c.path?.join(" / ") || c.label}${filters.collectionId === c.id ? " · selected" : ""}`}
                onPress={() => setFilters({ ...filters, collectionId: c.id })}
              />
            ))}
            <Copy heading>Tag</Copy>
            <Control
              title={`All tags${!filters.tag ? " · selected" : ""}`}
              onPress={() => setFilters({ ...filters, tag: undefined })}
            />
            {state.facets.tags.map((t) => (
              <Control
                key={t.id}
                title={`${t.label}${filters.tag === t.id ? " · selected" : ""}`}
                onPress={() => setFilters({ ...filters, tag: t.id })}
              />
            ))}
            <Copy heading>Read state</Copy>
            {(["all", "unread", "read"] as const).map((v) => (
              <Control
                key={v}
                title={`${v === "all" ? "Any read state" : v}${filters.readStatus === v ? " · selected" : ""}`}
                onPress={() => setFilters({ ...filters, readStatus: v })}
              />
            ))}
            <Copy heading>Saved date</Copy>
            {(["any", "week", "month", "year"] as const).map((v) => (
              <Control
                key={v}
                title={`${v === "any" ? "Any time" : `Past ${v}`}${filters.dateRange === v ? " · selected" : ""}`}
                onPress={() => setFilters({ ...filters, dateRange: v })}
              />
            ))}
            <Copy heading>Archive</Copy>
            {(["all", "active", "archived"] as const).map((v) => (
              <Control
                key={v}
                title={`${v === "all" ? "Including Archive" : v === "active" ? "Active saves" : "Archived saves"}${filters.archive === v ? " · selected" : ""}`}
                onPress={() => setFilters({ ...filters, archive: v })}
              />
            ))}
            <Control
              title="Reset filters"
              onPress={() => setFilters(globalSearchScope())}
            />
            <Control
              title="Apply filters"
              primary
              disabled={state.facets.phase === "loading"}
              onPress={() => {
                controller.apply(filters);
                closeFilters();
              }}
            />
            <Control title="Cancel" onPress={closeFilters} />
          </>
        ) : null}
      </Sheet>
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
            {preview.phase !== "error" ? (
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
