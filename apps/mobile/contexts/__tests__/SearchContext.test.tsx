import React from "react";
import {
  act,
  fireEvent,
  render,
  renderHook,
  waitFor,
} from "@testing-library/react-native";
import { AppState, BackHandler, Keyboard } from "react-native";
import { useAuth } from "../AuthContext";
import { SearchProvider, useNativeSearch } from "../SearchContext";
import { searchClient, streamAsk } from "@/lib/search-v2";
import SearchScreen from "@/app/search";
import { colors as mockColors } from "@/constants/theme";
import { globalSearchScope } from "@/lib/search-history";
jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useReducedMotion: () => true,
}));
jest.mock("../AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/search-v2", () => ({
  searchClient: jest.fn(),
  streamAsk: jest.fn(),
  searchFailure: async (error: any) => ({
    code: error.code || "SEARCH_UNAVAILABLE",
  }),
  SearchFailure: class extends Error {
    code: string;
    constructor(value: string) {
      super(value);
      this.code = value;
    }
  },
}));
jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors.light, scheme: "light" }),
}));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("@/components/web-home/FloatingNavigation", () => ({
  FloatingNavigation: () => null,
}));
const mockPush = jest.fn(),
  mockBack = jest.fn(),
  mockReplace = jest.fn(),
  mockRequireSignIn = jest.fn(),
  mockRemove = jest.fn();
let mockParams: { q?: string; from?: string } = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: mockReplace }),
  useNavigation: () => ({ addListener: () => mockRemove }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));
const intent = { query: "article", scope: globalSearchScope() };
const page = {
  version: 2,
  requestId: "r",
  intent,
  dateAnchor: new Date("2026-12-04"),
  ownerRevision: "1",
  policyVersion: "p",
  coverage: {
    literal: "ok",
    semantic: "ok",
    status: "complete",
    unembeddedSaves: 0,
  },
  hits: [
    {
      bookmarkId: "save",
      title: "Private article A",
      sourceUrl: "https://example.test",
      domain: "example.test",
      savedAt: new Date(),
      updatedAt: new Date(),
      collectionPath: [],
      tags: [],
      isRead: false,
      isArchived: false,
      isPrivateLink: false,
      processingStatus: "completed",
      match: "literal",
      evidence: {
        field: "article",
        origin: "extracted_article",
        text: "Original words",
        ranges: [],
        sourceVersion: "v",
        evidenceToken: "token",
      },
      displayTruncated: [],
    },
  ],
  returnedCount: 1,
  hasMore: false,
};
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-a" },
    ownerEpoch: 1,
    isLoading: false,
  });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: async () => page,
    searchV2Facets: async () => ({
      items: [],
      hasMore: false,
      ownerRevision: "1",
    }),
    searchV2Evidence: async () => ({
      bookmarkId: "save",
      title: "Private article A",
      domain: "example.test",
      evidence: page.hits[0].evidence,
    }),
  });
});
it("resets draft, rows and sheet synchronously on A→B with late transport blocked", async () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SearchProvider>{children}</SearchProvider>
  );
  const { result, rerender } = renderHook(() => useNativeSearch(), { wrapper });
  let release!: (value: any) => void;
  (searchClient as jest.Mock).mockReturnValueOnce(
    new Promise((r) => (release = r)),
  );
  const old = result.current.controller;
  act(() => old.draft("private A"));
  const pending = old.find(intent, false);
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-b" },
    ownerEpoch: 2,
    isLoading: false,
  });
  rerender({});
  expect(result.current.state.draft).toBe("");
  expect(result.current.state.hits).toEqual([]);
  await act(async () => {
    release({
      searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
      searchV2Query: async () => page,
    });
    await pending;
  });
  expect(result.current.state.hits).toEqual([]);
  expect(old.getSnapshot().hits).toEqual([]);
});
it("submits URL as Find, separates preview/open, preserves unsent draft during Apply and removes owner-private UI on switch", async () => {
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(view.getByLabelText("Search all your saves"), "article");
  expect(searchClient).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() => expect(view.getByText("Private article A")).toBeTruthy());
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    "https://example.test/unsent",
  );
  expect(view.queryByLabelText("Ask your saves")).toBeNull();
  fireEvent.press(view.getByLabelText("Filters"));
  await waitFor(() =>
    expect(
      view.getByLabelText("Apply filters").props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(view.getByLabelText("Apply filters"));
  await waitFor(() =>
    expect(view.getByLabelText("Search all your saves").props.value).toBe(
      "https://example.test/unsent",
    ),
  );
  fireEvent.press(view.getByLabelText("Preview match, Private article A"));
  await waitFor(() =>
    expect(view.getAllByText("Original words")).toHaveLength(1),
  );
  expect(mockPush).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Close"));
  fireEvent.press(view.getByLabelText("Open save, Private article A"));
  expect(mockPush).toHaveBeenCalledWith("/bookmark/save");
  expect(streamAsk).not.toHaveBeenCalled();
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-b" },
    ownerEpoch: 2,
    isLoading: false,
  });
  view.rerender(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  expect(view.queryByText("Private article A")).toBeNull();
  expect(view.getByLabelText("Search all your saves").props.value).toBe("");
});
it("removes rejected row quotes after closing Preview, preserves Open and refreshes without sending an unsent draft", async () => {
  const evidence = page.hits[0].evidence;
  const freshPage = {
    ...page,
    ownerRevision: "2",
    hits: [
      {
        ...page.hits[0],
        evidence: {
          ...evidence,
          text: "Fresh current words",
          evidenceToken: "fresh-token",
          sourceVersion: "v2",
        },
      },
    ],
  };
  const query = jest
    .fn()
    .mockResolvedValueOnce(page)
    .mockResolvedValueOnce(freshPage);
  const resolveEvidence = jest
    .fn()
    .mockRejectedValue({ code: "EVIDENCE_CHANGED" });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: query,
    searchV2Evidence: resolveEvidence,
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(view.getByLabelText("Search all your saves"), "article");
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() => expect(view.getByText("Original words")).toBeTruthy());
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    "unsent next idea",
  );
  fireEvent.press(view.getByLabelText("Preview match, Private article A"));
  await waitFor(() =>
    expect(
      view.getAllByText(
        "This passage has changed. Refresh results to see it as it is now.",
      ).length,
    ).toBeGreaterThan(0),
  );
  expect(view.getByLabelText("Open save")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Close"));
  expect(view.queryByText("Original words")).toBeNull();
  expect(view.getByText("Private article A")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Open save, Private article A"));
  expect(mockPush).toHaveBeenCalledWith("/bookmark/save");
  fireEvent.press(view.getByLabelText("Preview match, Private article A"));
  await waitFor(() =>
    expect(view.getByLabelText("Close")).toBeTruthy(),
  );
  expect(resolveEvidence).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getAllByLabelText("Refresh results")[0]);
  await waitFor(() =>
    expect(view.getByText("Fresh current words")).toBeTruthy(),
  );
  expect(query.mock.calls.at(-1)?.[0].searchQueryRequestV2).toMatchObject({
    intent,
  });
  expect(
    query.mock.calls.at(-1)?.[0].searchQueryRequestV2.cursor,
  ).toBeUndefined();
  expect(view.getByLabelText("Search all your saves").props.value).toBe(
    "unsent next idea",
  );
  expect(streamAsk).not.toHaveBeenCalled();
});
it("keeps old numbered source identity while removing its rejected passage and closes the answer on Refresh", async () => {
  const resolveEvidence = jest
    .fn()
    .mockRejectedValue({ code: "EVIDENCE_EXPIRED" });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: async () => page,
    searchV2Evidence: resolveEvidence,
  });
  (streamAsk as jest.Mock).mockImplementation(
    async (_client, request, _signal, callback) => {
      callback({
        event: "sources",
        runId: request.runId,
        sequence: 1,
        sources: [
          {
            number: 1,
            bookmarkId: "save",
            title: "Old named source",
            domain: "example.test",
            passages: [page.hits[0].evidence],
          },
        ],
      });
      callback({
        event: "delta",
        runId: request.runId,
        sequence: 2,
        text: "Old run claim [1]. ",
      });
      callback({
        event: "done",
        runId: request.runId,
        sequence: 3,
        outcome: "answered",
        usedSourceNumbers: [1],
      });
    },
  );
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    intent.query,
  );
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() =>
    expect(view.getByLabelText("Ask your saves")).toBeTruthy(),
  );
  fireEvent.press(view.getByLabelText("Ask your saves"));
  const citation = () => view.queryByRole("link", { name: "Source 1: Old named source" });
  await waitFor(() => expect(citation()).toBeTruthy());
  fireEvent.press(view.getByLabelText("Close"));
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    "new draft",
  );
  fireEvent.press(view.getByLabelText("View answer"));
  expect(
    view.getByLabelText("Ask again").props.accessibilityState.disabled,
  ).toBe(true);
  expect(streamAsk).toHaveBeenCalledTimes(1);
  fireEvent.press(citation()!);
  await waitFor(() =>
    expect(view.getByLabelText("Close")).toBeTruthy(),
  );
  await waitFor(() =>
    expect(
      view.getAllByText(
        "This passage has changed. Refresh results to see it as it is now.",
      ).length,
    ).toBeGreaterThan(0),
  );
  fireEvent.press(view.getByLabelText("Back"));
  expect(view.queryByText("Original words")).toBeNull();
  expect(view.getByText("Old run claim [1]. ")).toBeTruthy();
  expect(citation()).toBeNull();
  expect(
    view.getByLabelText("1. Old named source, example.test").props
      .accessibilityState.disabled,
  ).toBe(true);
  expect(resolveEvidence).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getAllByLabelText("Refresh results").at(-1)!);
  await waitFor(() =>
    expect(view.queryByText("Old run claim [1]. ")).toBeNull(),
  );
  expect(streamAsk).toHaveBeenCalledTimes(1);
});
it("does not carry a route prefill from A to B, and hides all private data while auth is unknown", () => {
  mockParams = { q: "private A" };
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  expect(view.getByLabelText("Search all your saves").props.value).toBe(
    "private A",
  );
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-b" },
    ownerEpoch: 2,
    isLoading: false,
  });
  view.rerender(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  expect(view.getByLabelText("Search all your saves").props.value).toBe("");
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-b" },
    ownerEpoch: 2,
    isLoading: true,
  });
  view.rerender(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  expect(view.queryByLabelText("Search all your saves")).toBeNull();
  expect(view.getByText("Checking your account…")).toBeTruthy();
});
it("clears private Search on auth rejection and admits explicit sign-in recovery with a retained SDK session", async () => {
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: "owner-a" },
    ownerEpoch: 1,
    isLoading: false,
    requireSignIn: mockRequireSignIn,
  });
  (searchClient as jest.Mock).mockResolvedValueOnce({
    searchV2Capabilities: async () => {
      throw { code: "AUTH_REQUIRED" };
    },
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(view.getByLabelText("Search all your saves"), "article");
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() => expect(view.getByLabelText("Sign in")).toBeTruthy());
  expect(view.queryByText("Private article A")).toBeNull();
  fireEvent.press(view.getByLabelText("Sign in"));
  expect(mockRequireSignIn).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});
it("aborts Ask on background and gives Back keyboard then sheet before route", async () => {
  const originalAppListener = jest
    .mocked(AppState.addEventListener)
    .getMockImplementation();
  let background!: (state: import("react-native").AppStateStatus) => void;
  const appListener = jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_event, callback) => {
      background = callback;
      return { remove: jest.fn() };
    });
  let back!: () => boolean | null | undefined;
  const backListener = jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((_event, callback) => {
      back = callback;
      return { remove: jest.fn() };
    });
  const keyboardVisible = jest
    .spyOn(Keyboard, "isVisible")
    .mockReturnValue(false);
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(view.getByLabelText("Search all your saves"), "article");
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() =>
    expect(view.getByLabelText("Ask your saves")).toBeTruthy(),
  );
  let signal!: AbortSignal;
  (streamAsk as jest.Mock).mockImplementation((_client, _request, s) => {
    signal = s;
    return new Promise(() => {});
  });
  fireEvent.press(view.getByLabelText("Ask your saves"));
  await waitFor(() => expect(signal).toBeDefined());
  act(() => background("background"));
  expect(signal.aborted).toBe(true);
  expect(
    view.getByText("Stopped. This answer is incomplete."),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText("Close"));
  fireEvent.press(view.getByLabelText("Filters"));
  keyboardVisible.mockReturnValue(true);
  act(() => expect(back()).toBe(true));
  expect(dismiss).toHaveBeenCalled();
  expect(view.getByText("Apply filters")).toBeTruthy();
  keyboardVisible.mockReturnValue(false);
  act(() => expect(back()).toBe(true));
  expect(view.queryByText("Apply filters")).toBeNull();
  expect(mockBack).not.toHaveBeenCalled();
  view.unmount();
  if (originalAppListener) appListener.mockImplementation(originalAppListener);
  backListener.mockRestore();
  keyboardVisible.mockRestore();
  dismiss.mockRestore();
});

it("offers a fresh search after an empty result without sending a second query", async () => {
  const query = jest
    .fn()
    .mockResolvedValue({ ...page, hits: [], returnedCount: 0 });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: query,
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    intent.query,
  );
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() =>
    expect(view.getByText("No matches")).toBeTruthy(),
  );
  expect(view.queryByLabelText("Ask your saves")).toBeNull();
  fireEvent.press(view.getByLabelText("Try another search"));
  expect(view.getByLabelText("Search all your saves").props.value).toBe("");
  expect(query).toHaveBeenCalledTimes(1);
  expect(streamAsk).not.toHaveBeenCalled();
});

it("marks a paginated count as loaded and keeps the continuation explicit", async () => {
  const query = jest
    .fn()
    .mockResolvedValue({ ...page, hasMore: true, nextCursor: "next" });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: query,
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    intent.query,
  );
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() => expect(view.getByText("1 match loaded")).toBeTruthy());
  expect(view.getByLabelText("Load more matches")).toBeTruthy();
  expect(query).toHaveBeenCalledTimes(1);
});

it("says where the list ends that more matches did not load, and keeps the ones it has", async () => {
  const query = jest
    .fn()
    .mockResolvedValueOnce({ ...page, hasMore: true, nextCursor: "next" })
    .mockRejectedValueOnce({ code: "NETWORK_UNAVAILABLE" })
    .mockResolvedValueOnce(page);
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: query,
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    intent.query,
  );
  fireEvent.press(view.getByLabelText("Find"));
  fireEvent.press(await view.findByLabelText("Load more matches"));
  expect(
    await view.findByText(
      "More matches could not be loaded. Connect to the internet and try again.",
    ),
  ).toBeTruthy();
  expect(view.getByText("Private article A")).toBeTruthy();
  expect(view.getAllByLabelText("Try again")).toHaveLength(1);
  fireEvent.press(view.getByLabelText("Try again"));
  await waitFor(() => expect(query).toHaveBeenCalledTimes(3));
  expect(query.mock.calls[2][0].searchQueryRequestV2.cursor).toBe("next");
});

it("returns to Home immediately with Reduce Motion enabled", () => {
  mockParams = { from: "home" };
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  expect(view.queryByLabelText("Filters")).toBeNull();
  expect(view.getByTestId("search-back")).toHaveStyle({ opacity: 1 });
  fireEvent.press(view.getByLabelText("Back to Home"));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("says in plain words when results are incomplete, and lets the person try again", async () => {
  const query = jest.fn().mockResolvedValue({
    ...page,
    coverage: {
      ...page.coverage,
      status: "limited",
      literal: "failed",
      unembeddedSaves: 8,
    },
  });
  (searchClient as jest.Mock).mockResolvedValue({
    searchV2Capabilities: async () => ({ find: "ready", ask: "ready" }),
    searchV2Query: query,
  });
  const view = render(
    <SearchProvider>
      <SearchScreen />
    </SearchProvider>,
  );
  fireEvent.changeText(
    view.getByLabelText("Search all your saves"),
    intent.query,
  );
  fireEvent.press(view.getByLabelText("Find"));
  await waitFor(() =>
    expect(view.getByText(/could not be searched in full/)).toBeTruthy(),
  );
  expect(
    view.getByText(/1 match loaded 8 saves can only be found by exact words/),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText("Try again"));
  await waitFor(() => expect(query).toHaveBeenCalledTimes(2));
});
