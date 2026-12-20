import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { SearchHitV2 } from "@cosmic-dolphin/api-client";
import {
  SearchRow,
  evidenceSegments,
  relatedCoverageNote,
} from "../SearchUI";
import { colors as mockColors } from "@/constants/theme";

const mockController = { rememberControl: jest.fn(), retry: jest.fn() };
let mockState = {
  intent: { query: "typography" },
  rejectedEvidenceTokens: new Set<string>(),
};
jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ state: mockState, controller: mockController }),
}));
jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors.light, scheme: "light" }),
}));

const hit = (overrides: Partial<SearchHitV2> = {}): SearchHitV2 => ({
  bookmarkId: "save-1",
  title: "The details that make type work",
  sourceUrl: "https://typejournal.design/type",
  domain: "typejournal.design",
  savedAt: new Date("2026-12-16T12:00:00.000Z"),
  updatedAt: new Date("2026-12-16T12:00:00.000Z"),
  collectionPath: [{ id: "c1", name: "Design" }],
  tags: ["type", "mobile"],
  isRead: false,
  isArchived: false,
  isPrivateLink: false,
  processingStatus: "completed",
  readingTimeMinutes: 6,
  match: "literal",
  evidence: {
    field: "article",
    origin: "extracted_article",
    text: "Good mobile typography starts with line length.",
    ranges: [{ start: 12, end: 22 }],
    evidenceToken: "token-1",
  },
  displayTruncated: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockState = {
    intent: { query: "typography" },
    rejectedEvidenceTokens: new Set<string>(),
  };
});

describe("relatedCoverageNote", () => {
  const coverage = {
    literal: "ok",
    semantic: "ok",
    unembeddedSaves: 0,
    status: "complete",
  } as const;
  it("is silent when nothing is missing", () => {
    expect(relatedCoverageNote(undefined)).toBeUndefined();
    expect(relatedCoverageNote(coverage)).toBeUndefined();
    expect(
      relatedCoverageNote({ ...coverage, status: "limited", literal: "failed" }),
    ).toBeUndefined();
  });
  it("says how many saves only match by words", () => {
    expect(
      relatedCoverageNote({ ...coverage, status: "limited", unembeddedSaves: 1 }),
    ).toBe("1 save can only be found by exact words for now.");
    expect(
      relatedCoverageNote({ ...coverage, status: "limited", unembeddedSaves: 5 }),
    ).toBe("5 saves can only be found by exact words for now.");
  });
  it("puts a failed related search first, because a retry fixes it", () => {
    expect(
      relatedCoverageNote({
        ...coverage,
        status: "limited",
        semantic: "failed",
        unembeddedSaves: 5,
      }),
    ).toBe(
      "Related matches didn't load this time. Search again to include them.",
    );
  });
});

describe("evidenceSegments", () => {
  it("applies the API's Unicode code point offsets after emoji", () => {
    expect(evidenceSegments("🌍 design", [{ start: 2, end: 8 }])).toEqual([
      { text: "🌍 ", highlight: false },
      { text: "design", highlight: true },
    ]);
  });
  it("prefers authoritative ranges over the query", () => {
    expect(
      evidenceSegments("Hello world", [{ start: 6, end: 11 }], "Hello"),
    ).toEqual([
      { text: "Hello ", highlight: false },
      { text: "world", highlight: true },
    ]);
  });
  it("merges overlapping and unsorted ranges", () => {
    expect(
      evidenceSegments("abcdef", [
        { start: 3, end: 6 },
        { start: 1, end: 4 },
      ]),
    ).toEqual([
      { text: "a", highlight: false },
      { text: "bcdef", highlight: true },
    ]);
  });
  it("drops out-of-bounds ranges and falls back to a literal query match", () => {
    expect(
      evidenceSegments(
        "a.c and abc",
        [
          { start: -1, end: 3 },
          { start: 0, end: 99 },
        ],
        "a.c",
      ),
    ).toEqual([
      { text: "a.c", highlight: true },
      { text: " and abc", highlight: false },
    ]);
  });
  it("falls back to case-insensitive literal matches for empty ranges", () => {
    expect(evidenceSegments("Type TYPE type", [], "type")).toEqual([
      { text: "Type", highlight: true },
      { text: " ", highlight: false },
      { text: "TYPE", highlight: true },
      { text: " ", highlight: false },
      { text: "type", highlight: true },
    ]);
  });
  it("leaves text unhighlighted when the query does not occur", () => {
    expect(evidenceSegments("nothing here", [], "zzz")).toEqual([
      { text: "nothing here", highlight: false },
    ]);
    expect(evidenceSegments("nothing here", [], "")).toEqual([
      { text: "nothing here", highlight: false },
    ]);
    expect(evidenceSegments("", [], "x")).toEqual([]);
  });
});

it("taps the row to open and keeps Preview match separate", () => {
  const open = jest.fn();
  const preview = jest.fn();
  const view = render(<SearchRow hit={hit()} open={open} preview={preview} />);
  expect(
    view.getByLabelText("Open save, The details that make type work"),
  ).toBeTruthy();
  expect(
    view.getByLabelText("Preview match, The details that make type work"),
  ).toBeTruthy();
  fireEvent.press(
    view.getByLabelText("Preview match, The details that make type work"),
  );
  expect(preview).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  expect(mockController.rememberControl).toHaveBeenCalled();
  fireEvent.press(
    view.getByLabelText("Open save, The details that make type work"),
  );
  expect(open).toHaveBeenCalledTimes(1);
  expect(preview).toHaveBeenCalledTimes(1);
});

it("highlights evidence, labels related matches and shows only states that differ from the default", () => {
  const view = render(
    <SearchRow
      hit={hit({
        match: "related",
        isRead: true,
        isArchived: true,
        isPrivateLink: true,
        processingStatus: "processing",
      })}
      open={jest.fn()}
      preview={jest.fn()}
    />,
  );
  expect(view.getByText("Related")).toBeTruthy();
  expect(view.getByText("typography")).toBeTruthy();
  expect(
    view.getByText(
      /typejournal\.design · .+ · Read · Archived · Private link · Processing/,
    ),
  ).toBeTruthy();
  expect(view.queryByText(/type · mobile/)).toBeNull();
});

it("keeps generated passages labelled and free of Markdown", () => {
  const view = render(
    <SearchRow
      hit={hit({
        evidence: {
          field: "generated_summary",
          origin: "generated",
          text: "## Key Points\n\n- Good typography helps.",
          ranges: [{ start: 22, end: 32 }],
          evidenceToken: "token-4",
        },
      })}
      open={jest.fn()}
      preview={jest.fn()}
    />,
  );
  expect(view.getByText("Brief")).toBeTruthy();
  expect(view.getByText("typography")).toBeTruthy();
  expect(view.queryByText(/Key Points|#|- Good/)).toBeNull();
});

it("marks a title match in the title instead of repeating it below", () => {
  const view = render(
    <SearchRow
      hit={hit({
        title: "Typography is a service",
        evidence: {
          field: "title",
          origin: "metadata",
          text: "Typography is a service",
          ranges: [{ start: 0, end: 10 }],
          evidenceToken: "token-5",
        },
      })}
      open={jest.fn()}
      preview={jest.fn()}
    />,
  );
  expect(view.getAllByText("Typography")).toHaveLength(1);
  expect(view.queryByText("Title")).toBeNull();
});

it("falls back to the committed query when ranges are empty", () => {
  const view = render(
    <SearchRow
      hit={hit({
        evidence: {
          field: "note",
          origin: "owner_text",
          text: "Remember TYPOGRAPHY notes",
          ranges: [],
          evidenceToken: "token-2",
        },
      })}
      open={jest.fn()}
      preview={jest.fn()}
    />,
  );
  expect(view.getByText("Your note")).toBeTruthy();
  expect(view.getByText("TYPOGRAPHY")).toBeTruthy();
});

it("hides rejected evidence, keeps Open, and refreshes via the controller", () => {
  mockState.rejectedEvidenceTokens = new Set(["token-1"]);
  const open = jest.fn();
  const view = render(
    <SearchRow hit={hit()} open={open} preview={jest.fn()} />,
  );
  expect(
    view.queryByText("Good mobile typography starts with line length."),
  ).toBeNull();
  expect(
    view.getByText(
      "This passage has changed. Refresh results to inspect current evidence.",
    ),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText("Refresh results"));
  expect(mockController.retry).toHaveBeenCalledTimes(1);
  fireEvent.press(
    view.getByLabelText("Open save, The details that make type work"),
  );
  expect(open).toHaveBeenCalledTimes(1);
});

it("renders only the field label when evidence text is empty", () => {
  const view = render(
    <SearchRow
      hit={hit({
        evidence: {
          field: "url",
          origin: "metadata",
          text: "",
          ranges: [],
          evidenceToken: "token-3",
        },
      })}
      open={jest.fn()}
      preview={jest.fn()}
    />,
  );
  expect(view.getByText("URL")).toBeTruthy();
});
