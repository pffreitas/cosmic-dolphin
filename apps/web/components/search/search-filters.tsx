"use client";
import * as React from "react";
import type { SearchScopeV2 } from "@cosmic-dolphin/api-client";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSearchSession } from "@/components/providers/search-provider";
import { GLOBAL_SCOPE } from "@/lib/search/intent";

export function SearchFilters() {
  const { state, session } = useSearchSession();
  const returnFocus = React.useRef<{ element: HTMLElement; epoch: number }>();
  const scope = state.filterDraft ?? state.scope;
  function edit(key: keyof SearchScopeV2, value: string) {
    session.editFilters({
      ...scope,
      [key]: value === "__all__" ? undefined : value,
    });
  }
  const collection = state.facets.collections.find(
    (c) => c.id === scope.collectionId,
  );
  const controls = [
    {
      key: "collectionId" as const,
      label: "Collection or topic",
      value: scope.collectionId ?? "__all__",
      selected:
        collection?.path?.join(" › ") ??
        collection?.label ??
        (scope.collectionId ? "Selected collection" : "All collections"),
      options: [
        { id: "__all__", label: "All collections" },
        ...state.facets.collections.map((c) => ({
          id: c.id,
          label: c.path?.join(" › ") ?? c.label,
        })),
      ],
    },
    {
      key: "tag" as const,
      label: "Tag",
      value: scope.tag ?? "__all__",
      selected: scope.tag ?? "All tags",
      options: [{ id: "__all__", label: "All tags" }, ...state.facets.tags],
    },
    {
      key: "readStatus" as const,
      label: "Read status",
      value: scope.readStatus,
      selected: scope.readStatus,
      options: ["all", "read", "unread"].map((id) => ({ id, label: id })),
    },
    {
      key: "dateRange" as const,
      label: "Saved date",
      value: scope.dateRange,
      selected:
        scope.dateRange === "any" ? "Any time" : `Past ${scope.dateRange}`,
      options: ["any", "week", "month", "year"].map((id) => ({
        id,
        label: id === "any" ? "Any time" : `Past ${id}`,
      })),
    },
    {
      key: "archive" as const,
      label: "Archive",
      value: scope.archive,
      selected: scope.archive,
      options: ["all", "active", "archived"].map((id) => ({ id, label: id })),
    },
  ];
  return (
    <Sheet
      open={!!state.filterDraft}
      onOpenChange={(open) => {
        if (!open) session.closeFilters();
      }}
    >
      <SheetContent
        onOpenAutoFocus={() => {
          returnFocus.current = {
            element: document.activeElement as HTMLElement,
            epoch: state.epoch,
          };
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocus.current;
          if (target?.epoch === state.epoch && target.element?.isConnected)
            target.element.focus();
        }}
        className="flex w-full flex-col overflow-y-auto [&>button]:size-11 sm:max-w-md"
      >
        <SheetTitle>Refine your search</SheetTitle>
        <SheetDescription>
          Filters apply to Find and Ask. Parent collections include all
          descendants.
        </SheetDescription>
        {state.facetPhase === "loading" ? (
          <p role="status" className="type-body-sm text-fg-secondary">
            Loading all filter choices…
          </p>
        ) : null}
        {state.facetPhase === "error" || state.facetError ? (
          <div role="status">
            <p className="type-body-sm">{state.facetError ?? "Filter choices are unavailable."}</p>
            <Button
              variant="secondary"
              className="min-h-11"
              onClick={() => void session.loadFacets()}
            >
              Retry filter choices
            </Button>
          </div>
        ) : null}
        <div className="my-4 space-y-5">
          {controls.map((c) => (
            <div key={c.key}>
              <p id={`filter-${c.key}`} className="mb-2 type-body-sm font-medium">
                {c.label}
              </p>
              <Select
                value={c.value}
                onValueChange={(value) => edit(c.key, value)}
              >
                <SelectTrigger
                  className="min-h-11"
                  aria-labelledby={`filter-${c.key}`}
                  disabled={
                    (c.key === "collectionId" || c.key === "tag") &&
                    state.facetPhase !== "ready"
                  }
                >
                  <SelectValue>{c.selected}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {c.options.map((option) => (
                    <SelectItem
                      key={option.id}
                      value={option.id}
                      className="min-h-11"
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => session.editFilters({ ...GLOBAL_SCOPE })}
          >
            Reset filters
          </Button>
          <Button
            variant="secondary"
            className="min-h-11"
            onClick={() => session.closeFilters()}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            className="min-h-11"
            onClick={() => session.applyFilters()}
          >
            Apply filters
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
