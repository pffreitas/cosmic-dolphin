import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import {
  SearchFilterBar,
  SearchSuggestions,
  activeFilterChips,
} from "../SearchSuggestions";
import type { SearchState } from "@/lib/search-controller";
import { colors as mockColors } from "@/constants/theme";
import { globalSearchScope } from "@/lib/search-history";

const mockController = {
  replay: jest.fn(),
  removeHistory: jest.fn(),
  purgeHistory: jest.fn(),
  apply: jest.fn(),
  rememberControl: jest.fn(),
};
let mockState: Pick<SearchState, "draft" | "scope" | "recents" | "facets">;
jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ state: mockState, controller: mockController }),
}));
jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors.light, scheme: "light" }),
}));

const facets: SearchState["facets"] = {
  phase: "ready",
  collections: [
    { id: "topic", label: "Research", path: ["Parent", "Research"] },
    { id: "writing", label: "Writing" },
  ],
  tags: [{ id: "type", label: "type" }],
};

const recent = {
  intent: {
    query: "offline reading",
    scope: { ...globalSearchScope(), readStatus: "unread" as const },
  },
  committedAt: "2026-12-19T10:00:00.000Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockState = {
    draft: "",
    scope: globalSearchScope(),
    recents: [recent],
    facets,
  };
});

it("replays, removes and clears recent searches", () => {
  const view = render(<SearchSuggestions />);
  expect(view.getByText("Recent searches")).toBeTruthy();
  expect(view.getByText("offline reading")).toBeTruthy();
  expect(view.getByText("Unread")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Search again: offline reading, Unread"));
  expect(mockController.replay).toHaveBeenCalledWith(recent.intent);
  fireEvent.press(
    view.getByLabelText("Remove recent search: offline reading, Unread"),
  );
  expect(mockController.removeHistory).toHaveBeenCalledWith(recent.intent);
  fireEvent.press(view.getByLabelText("Clear all recent searches"));
  expect(mockController.purgeHistory).toHaveBeenCalledTimes(1);
  expect(mockController.rememberControl).toHaveBeenCalled();
});

it("shows guidance and no recents section when history is empty", () => {
  mockState = { ...mockState, recents: [] };
  const view = render(<SearchSuggestions />);
  expect(view.getByText("Search by title, phrase, note or URL.")).toBeTruthy();
  expect(view.queryByText("Recent searches")).toBeNull();
  expect(view.queryByLabelText("Clear all recent searches")).toBeNull();
});

it("offers real collection shortcuts only when facets provide them", () => {
  mockState = { ...mockState, facets: { ...facets, collections: [] } };
  const empty = render(<SearchSuggestions />);
  expect(empty.queryByText("Search in a collection")).toBeNull();
  empty.unmount();

  mockState.facets = facets;
  mockState.scope = { ...globalSearchScope(), tag: "type" };
  const view = render(<SearchSuggestions />);
  fireEvent.press(
    view.getByLabelText("Search in collection: Parent / Research"),
  );
  expect(mockController.apply).toHaveBeenCalledWith({
    ...globalSearchScope(),
    tag: "type",
    collectionId: "topic",
  });
});

const bar = (onFilters = jest.fn()) => (
  <SearchFilterBar filtersRef={React.createRef()} onFilters={onFilters} />
);

it("renders active chips with facet labels and removes only one dimension", () => {
  mockState.scope = {
    collectionId: "topic",
    tag: "type",
    readStatus: "unread",
    dateRange: "month",
    archive: "active",
  };
  const view = render(bar());
  expect(view.getByLabelText("Filters, 5 applied")).toBeTruthy();
  expect(view.getByText("Parent / Research")).toBeTruthy();
  expect(view.getByText("Past month")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Remove filter: Past month"));
  expect(mockController.apply).toHaveBeenCalledWith({
    collectionId: "topic",
    tag: "type",
    readStatus: "unread",
    dateRange: "any",
    archive: "active",
  });
  fireEvent.press(view.getByLabelText("Remove filter: Parent / Research"));
  expect(mockController.apply).toHaveBeenLastCalledWith(
    expect.objectContaining({
      collectionId: undefined,
      tag: "type",
      archive: "active",
    }),
  );
});

it("offers Filters without chips for a default scope", () => {
  const onFilters = jest.fn();
  const view = render(bar(onFilters));
  expect(view.queryByLabelText(/Remove filter:/)).toBeNull();
  fireEvent.press(view.getByLabelText("Filters"));
  expect(onFilters).toHaveBeenCalledTimes(1);
});

it("activeFilterChips returns empty for defaults and preserves other fields", () => {
  expect(activeFilterChips(globalSearchScope(), facets)).toEqual([]);
  const chips = activeFilterChips(
    { ...globalSearchScope(), readStatus: "read", archive: "archived" },
    facets,
  );
  expect(chips.map((c) => c.label)).toEqual(["Read", "Archived saves"]);
  expect(chips[0].next).toEqual({
    readStatus: "all",
    dateRange: "any",
    archive: "archived",
  });
});
