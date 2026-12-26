import React, { useState } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Modal, Platform, ScrollView } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";
import type { PreviewState, SearchState } from "@/lib/search-controller";
import type { SearchScopeV2, SearchHitV2 } from "@cosmic-dolphin/api-client";
import { SearchSheets } from "../SearchSheets";
import { globalSearchScope } from "@/lib/search-history";
import { colors as mockColors } from "@/constants/theme";

const mockController = {
  apply: jest.fn(),
  loadFacets: jest.fn(),
  closePreview: jest.fn(),
  retry: jest.fn(),
  retryPreview: jest.fn(),
  draft: jest.fn(),
  preview: jest.fn(),
  previewFilterCount: jest.fn(),
};
type SheetState = Pick<
  SearchState,
  "draft" | "intent" | "facets" | "filterCount" | "offline"
> & {
  hits: Pick<
    SearchHitV2,
    | "bookmarkId"
    | "title"
    | "domain"
    | "evidence"
    | "collectionPath"
    | "tags"
    | "isRead"
    | "readingTimeMinutes"
  >[];
  preview?: PreviewState;
};
const defaultState: SheetState = {
  intent: { query: "committed words", scope: globalSearchScope() },
  draft: "unsent words",
  hits: [],
  facets: {
    phase: "ready",
    collections: [
      { id: "topic", label: "Research", path: ["Parent", "Research"] },
    ],
    tags: Array.from({ length: 1000 }, (_, n) => ({
      id: `tag-${n}`,
      label: `Tag ${n}`,
    })),
  },
  preview: undefined,
  filterCount: undefined,
  offline: undefined,
};
let mockState: SheetState = { ...defaultState };
jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ state: mockState, controller: mockController }),
}));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors.light, scheme: "light" }),
}));
beforeEach(() => {
  jest.clearAllMocks();
  mockState = { ...defaultState, hits: [] };
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());
function Harness() {
  const [filters, setFilters] = useState<SearchScopeV2 | undefined>(
    mockState.preview ? undefined : globalSearchScope(),
  );
  return (
    <SearchSheets
      filters={filters}
      setFilters={setFilters}
      closeFilters={() => setFilters(undefined)}
      closePreview={() => {}}
      open={() => {}}
    />
  );
}
function inScrollView(node: ReactTestInstance) {
  for (let parent = node.parent; parent; parent = parent.parent)
    if (
      parent.type === ScrollView ||
      (typeof parent.type === "string" && parent.type.includes("ScrollView"))
    )
      return true;
  return false;
}
function makeHit(n: number): SheetState["hits"][number] {
  return {
    bookmarkId: `b${n}`,
    title: `Save ${n}`,
    domain: `example${n}.com`,
    collectionPath: [{ id: "c", name: "Design" }],
    tags: ["type"],
    isRead: false,
    readingTimeMinutes: n,
    evidence: {
      field: "article",
      origin: "extracted_article",
      text: `Passage ${n}`,
      ranges: [],
      evidenceToken: `tok-${n}`,
    },
  };
}
it("keeps actions outside scrolling vocabulary and searches the complete tag set without rendering it initially", async () => {
  const view = render(<Harness />);
  expect(view.getAllByRole("button").length).toBeLessThan(20);
  expect(view.queryByText("Tag 999")).toBeNull();
  expect(inScrollView(view.getByLabelText("Apply filters"))).toBe(false);
  fireEvent.press(view.getByLabelText("Tag, All tags"));
  expect(view.getAllByRole("button").length).toBeLessThan(100);
  fireEvent.changeText(view.getByLabelText("Find a tag"), "Tag 999");
  await waitFor(() => expect(view.getByLabelText("Tag 999")).toBeTruthy());
  fireEvent.press(view.getByLabelText("Tag 999"));
  expect(view.getByLabelText("Tag, Tag 999")).toBeTruthy();
  expect(mockController.apply).not.toHaveBeenCalled();
  expect(mockController.draft).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Apply filters"));
  expect(mockController.apply).toHaveBeenCalledWith({
    ...globalSearchScope(),
    tag: "tag-999",
  });
  expect(view.queryByText("Apply filters")).toBeNull();
});
it("keeps all five dimensions, full collection paths and staged edits when Android's Back leaves a list", () => {
  jest.replaceProperty(Platform, "OS", "android");
  const view = render(<Harness />);
  expect(
    view.getByLabelText("Any").props.accessibilityState.checked,
  ).toBe(true);
  fireEvent.press(view.getByLabelText("Unread"));
  expect(
    view.getByLabelText("Unread").props.accessibilityState.checked,
  ).toBe(true);
  fireEvent.press(view.getByLabelText("Collection, All collections"));
  fireEvent.press(view.getByLabelText("Parent / Research"));
  expect(
    view.getByLabelText("Collection, Parent / Research"),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText("Saved date, Any time"));
  fireEvent.press(view.getByLabelText("Past month"));
  fireEvent.press(view.getByLabelText("Archive, Including Archive"));
  const modal = view
    .UNSAFE_getAllByType(Modal)
    .find((node) => node.props.visible)!;
  fireEvent(modal, "requestClose");
  expect(view.getByLabelText("Archive, Including Archive")).toBeTruthy();
  expect(mockController.apply).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Apply filters"));
  expect(mockController.apply).toHaveBeenCalledWith({
    ...globalSearchScope(),
    collectionId: "topic",
    readStatus: "unread",
    dateRange: "month",
  });
});
it("lets Close erase staged choices and keeps Apply available while vocabulary loads", () => {
  mockState = {
    ...mockState,
    facets: { ...mockState.facets, phase: "loading" },
  };
  const view = render(<Harness />);
  expect(
    view.getByLabelText("Apply filters").props.accessibilityState.disabled,
  ).toBeFalsy();
  fireEvent.press(view.getByLabelText("Unread"));
  fireEvent.press(view.getByLabelText("Close"));
  expect(mockController.apply).not.toHaveBeenCalled();
  expect(view.queryByText("Apply filters")).toBeNull();
  expect(mockController.previewFilterCount).toHaveBeenLastCalledWith(undefined);
});
it("requests a live count for staged filters and shows it only when defined", () => {
  const view = render(<Harness />);
  expect(mockController.previewFilterCount).toHaveBeenCalledWith(
    globalSearchScope(),
  );
  expect(view.queryByText(/matches for these filters/)).toBeNull();
  fireEvent.press(view.getByLabelText("Unread"));
  expect(mockController.previewFilterCount).toHaveBeenLastCalledWith({
    ...globalSearchScope(),
    readStatus: "unread",
  });
  mockState = { ...mockState, filterCount: 3 };
  view.update(<Harness />);
  expect(view.getByText("3 matches for these filters")).toBeTruthy();
  expect(view.getByLabelText("Apply filters")).toBeTruthy();
  mockState = { ...mockState, filterCount: 1 };
  view.update(<Harness />);
  expect(view.getByText("1 match for these filters")).toBeTruthy();
});
it("pages result previews with exact evidence, matching bookmark and token", () => {
  const hits = [makeHit(1), makeHit(2), makeHit(3)];
  mockState = {
    ...mockState,
    hits,
    preview: {
      origin: "result",
      phase: "ready",
      token: "tok-2",
      title: "Save 2",
      domain: "example2.com",
      bookmarkId: "b2",
      evidence: hits[1].evidence,
    },
  };
  const view = render(<Harness />);
  expect(view.getByText("Match 2 of 3")).toBeTruthy();
  expect(view.getByText("example2.com · Design · Unread · 2 min · type")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Next match"));
  expect(mockController.preview).toHaveBeenCalledWith(
    "b3",
    "Save 3",
    "example3.com",
    hits[2].evidence,
    "result",
  );
  fireEvent.press(view.getByLabelText("Previous match"));
  expect(mockController.preview).toHaveBeenCalledWith(
    "b1",
    "Save 1",
    "example1.com",
    hits[0].evidence,
    "result",
  );
  expect(view.getByLabelText("Open save")).toBeTruthy();
  expect(view.getByLabelText("Close")).toBeTruthy();
});
it("disables paging at the first and last result", () => {
  const hits = [makeHit(1), makeHit(2)];
  mockState = {
    ...mockState,
    hits,
    preview: {
      origin: "result",
      phase: "ready",
      token: "tok-1",
      title: "Save 1",
      domain: "example1.com",
      bookmarkId: "b1",
      evidence: hits[0].evidence,
    },
  };
  const view = render(<Harness />);
  expect(
    view.getByLabelText("Previous match").props.accessibilityState.disabled,
  ).toBe(true);
  expect(
    view.getByLabelText("Next match").props.accessibilityState.disabled,
  ).toBeFalsy();
  const last = hits[1];
  mockState.preview = {
    ...last,
    token: last.evidence.evidenceToken,
    phase: "ready",
    origin: "result",
  };
  view.rerender(<Harness />);
  expect(
    view.getByLabelText("Next match").props.accessibilityState.disabled,
  ).toBe(true);
  expect(
    view.getByLabelText("Previous match").props.accessibilityState.disabled,
  ).toBeFalsy();
});
it("does not page Ask citations or previews whose token is stale", () => {
  const hits = [makeHit(1), makeHit(2)];
  mockState = {
    ...mockState,
    hits,
    preview: {
      origin: "answer",
      phase: "ready",
      token: "tok-1",
      title: "Save 1",
      domain: "example1.com",
      bookmarkId: "b1",
      evidence: hits[0].evidence,
    },
  };
  let view = render(<Harness />);
  expect(view.queryByLabelText("Next match")).toBeNull();
  expect(view.queryByText("Match 1 of 2")).toBeNull();
  expect(view.getByLabelText("Close")).toBeTruthy();
  view.unmount();
  mockState = {
    ...mockState,
    preview: { ...mockState.preview!, origin: "result", token: "old-token" },
  };
  view = render(<Harness />);
  expect(view.queryByLabelText("Next match")).toBeNull();
});
it("preserves stale evidence refresh and retry behaviour", () => {
  mockState = {
    ...mockState,
    preview: {
      phase: "error",
      error: "EVIDENCE_CHANGED",
      token: "tok-1",
      title: "Save 1",
      domain: "example1.com",
      bookmarkId: "b1",
    },
  };
  const view = render(<Harness />);
  expect(view.getByLabelText("Refresh results")).toBeTruthy();
  expect(view.getByLabelText("Open save")).toBeTruthy();
  expect(view.getByLabelText("Close")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Refresh results"));
  expect(mockController.closePreview).toHaveBeenCalled();
  expect(mockController.retry).toHaveBeenCalled();
});
