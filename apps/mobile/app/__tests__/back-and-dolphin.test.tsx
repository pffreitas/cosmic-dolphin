import React, { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import { AccessibilityInfo, Alert, FlatList, Keyboard } from "react-native";
import type { Bookmark, FeedItem } from "@cosmic-dolphin/api-client";
import { BrandMark } from "@/components/BrandMark";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { SearchProvider } from "@/contexts/SearchContext";
import { useBookmarks } from "@/hooks/useBookmarks";
import { homeRemovals } from "@/lib/home-removals";
import { MobileAPI } from "@/lib/mobile-api";
import { searchClient } from "@/lib/search-v2";
import TabLayout from "../(tabs)/_layout";
import HomeScreen from "../(tabs)/index";
import LibraryScreen from "../(tabs)/library";
import BookmarkDetailScreen from "../bookmark/[id]";
import SearchScreen from "../search";
import { systemMenu } from "../../test/system-menu";

// Stands in for native handles: a node is known by what VoiceOver would say.
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/jest/mocks/RendererProxy"), findNodeHandle: (node?: { props: { accessibilityLabel?: string } }) => node?.props.accessibilityLabel ?? null,
}));
const mockUser = { id: "reader", email: "reader@example.invalid" };
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser, ownerEpoch: 0, isLoading: false, signOutBusy: false, requireSignIn: jest.fn() }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/contexts/CaptureContext", () => { const captures = { captures: [], revision: 0, save: jest.fn(), acknowledge: jest.fn(), drain: jest.fn(async () => {}) }; return { useCaptures: () => captures }; });
jest.mock("@/lib/supabase", () => ({ supabase: { auth: {} } }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("react-native-markdown-display", () => function Markdown() { return null; });
jest.mock("@/hooks/useBookmarks", () => ({ useBookmarks: jest.fn() }));
jest.mock("@/lib/search-v2", () => ({ ...jest.requireActual("@/lib/search-v2"), searchClient: jest.fn() }));
jest.mock("@/lib/mobile-api", () => ({ nativeBookmark: (value: unknown) => value, MobileAPI: new Proxy({} as Record<string, jest.Mock>, { get: (calls, name: string) => (calls[name] ??= jest.fn()) }) }));

// The router's test build installs the shipped mock, which leaves this hook out.
Object.assign(jest.requireMock("react-native-reanimated"), { useReducedMotion: () => true });

const bookmark = (id: string): Bookmark => ({ id, userId: "reader", title: `Article ${id}`, sourceUrl: `https://${id}.example/article`, createdAt: new Date(), updatedAt: new Date(), processingStatus: "completed", cosmicBriefSummary: `Summary ${id}`, likeCount: 0, isLikedByCurrentUser: false }) as Bookmark;
const item = (id: string): FeedItem => ({ type: "own_save", bookmark: bookmark(id) });
const hit = { bookmarkId: "found", title: "Article found", domain: "found.example", sourceUrl: "https://found.example", savedAt: new Date(), updatedAt: new Date(), collectionPath: [], tags: [], isRead: false, isArchived: false, isPrivateLink: false, processingStatus: "completed", match: "literal", evidence: { field: "article", origin: "extracted_article", text: "Found", ranges: [], sourceVersion: "v", evidenceToken: "t" } };

const scrolls = jest.spyOn(FlatList.prototype, "scrollToOffset");
let homes = 0;
let ask = "off";
function Home() { useEffect(() => { homes += 1; }, []); return <HomeScreen />; }
const pages = {
  _layout: () => <SearchProvider><Stack screenOptions={{ headerShown: false }} /></SearchProvider>,
  "(tabs)/_layout": TabLayout, "(tabs)/index": Home, "(tabs)/library": LibraryScreen,
  "(tabs)/capture": () => null, "(tabs)/profile": () => null, "(tabs)/explore": () => null,
  "bookmark/[id]": BookmarkDetailScreen, search: SearchScreen,
};
const start = async (url: string) => { const view = renderRouter(pages, { initialUrl: url }); await act(async () => {}); return view; };
const press = async (name: string | RegExp) => { await act(async () => { fireEvent.press(screen.getByRole("button", { name })); }); await act(async () => { jest.advanceTimersByTime(50); }); };
const dolphin = () => press("Go to Home");
const marks = () => within(screen.getByTestId("app-header")).UNSAFE_queryAllByType(BrandMark);
const find = async (query: string) => {
  const field = screen.UNSAFE_getByProps({ placeholder: "Search your saves", returnKeyType: "search" });
  await act(async () => { fireEvent.changeText(field, query); });
  await act(async () => { fireEvent(field, "submitEditing"); });
  await screen.findByText("Article found");
};

beforeEach(async () => {
  await AsyncStorage.clear(); jest.clearAllMocks(); homeRemovals.clear(); homes = 0; ask = "off";
  scrolls.mockImplementation(() => {});
  const api = MobileAPI as unknown as Record<string, jest.Mock>;
  api.feed.mockResolvedValue({ items: ["one", "two", "three"].map(item) });
  api.sections.mockResolvedValue([]);
  api.resume.mockResolvedValue({ items: [] });
  api.counts.mockResolvedValue({ all: 9, unread: 9, archived: 0, inbox: 0, collections: [] });
  api.collections.mockResolvedValue([]);
  api.bookmark.mockImplementation(async (id: string) => bookmark(id));
  api.content.mockResolvedValue({ blocks: [], wordCount: 0, source: "extracted", updatedAt: new Date() });
  api.picks.mockResolvedValue({ items: [] });
  api.comments.mockResolvedValue({ comments: [] });
  api.highlights.mockResolvedValue([]);
  api.progress.mockResolvedValue(null);
  api.read.mockResolvedValue({}); api.remove.mockResolvedValue(undefined);
  jest.mocked(useBookmarks).mockReturnValue({ bookmarks: [bookmark("two")], isLoading: false, refresh: jest.fn(async () => {}), loadMore: jest.fn() } as never);
  jest.mocked(searchClient).mockResolvedValue({
    searchV2Capabilities: async () => ({ version: 2, find: "ready", semantic: "ready", ask }),
    searchV2Facets: async () => ({ collections: [], tags: [] }),
    searchV2Query: async ({ searchQueryRequestV2, ...rest }: { searchQueryRequestV2?: { intent: unknown } }) => ({ version: 2, requestId: "req", intent: searchQueryRequestV2?.intent ?? (Object.values(rest)[0] as { intent: unknown }).intent, dateAnchor: new Date(), ownerRevision: "1", policyVersion: "p", coverage: { literal: "ok", semantic: "ok", status: "complete", unembeddedSaves: 0 }, hits: [hit], hasMore: false }),
  } as never);
});

describe("the header", () => {
  it("shows the mark on Home, and Back to Home on Library", async () => {
    await start("/");
    await screen.findByText("Article one");
    expect(marks()).toHaveLength(1);
    await act(async () => router.push("/library"));
    expect(marks()).toHaveLength(0);
    await press("Go back");
    expect(screen.getByText("Article one")).toBeTruthy();
    expect(homes).toBe(1);
  });

  it("fades from the mark only when Search opens from Home", async () => {
    await start("/");
    await press("Search all your saves");
    expect(screen.getByTestId("search-mark")).toBeTruthy();
    await press("Back to Home");
    await act(async () => router.push("/library"));
    await press("Search all your saves");
    expect(screen.queryByTestId("search-mark")).toBeNull();
    expect(screen.getByRole("button", { name: "Back to Library" })).toBeTruthy();
  });
});

describe("the dolphin", () => {
  it.each([
    ["Library", async () => { await act(async () => router.push("/library")); }],
    ["saved detail", async () => { await press("Open Article two"); }],
    ["Search", async () => { await press("Search all your saves"); }],
    ["a result opened from Search", async () => { await press("Search all your saves"); await find("found"); await press(/^Open Article found|^Article found/); }],
    ["Library opened from saved detail", async () => { await press("Open Article two"); await act(async () => router.push("/library")); }],
  ])("returns from %s to the Home that was left", async (_place, leave) => {
    const view = await start("/");
    await screen.findByText("Article one");
    await leave();
    expect(view.getPathname()).not.toBe("/");
    await dolphin();
    expect(view.getPathname()).toBe("/");
    expect(screen.getByText("Article one")).toBeTruthy();
    expect(router.canGoBack()).toBe(false);
    expect(homes).toBe(1);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
  });

  it.each(["/library", "/bookmark/two", "/search"])("opens Home from a cold link to %s", async url => {
    const view = await start(url);
    await dolphin();
    expect(view.getPathname()).toBe("/");
    expect(await screen.findByText("Article one")).toBeTruthy();
    expect(homes).toBe(1);
  });
});

describe("Back", () => {
  it("returns from a result to the same search, then to Home in place", async () => {
    const view = await start("/");
    await press("Search all your saves");
    await find("found");
    await press(/^Open Article found|^Article found/);
    expect(view.getPathname()).toBe("/bookmark/found");
    await press("Back to search");
    expect(screen.getByText("Article found")).toBeTruthy();
    expect(screen.UNSAFE_getByProps({ returnKeyType: "search" }).props.value).toBe("found");
    await press("Back to Home");
    expect(screen.getByText("Article one")).toBeTruthy();
    expect(homes).toBe(1);
  });

  it("returns from Library to the save that opened it", async () => {
    const view = await start("/");
    await press("Open Article two");
    await act(async () => router.push("/library"));
    await press("Go back");
    expect(view.getPathname()).toBe("/bookmark/two");
    await press("Go back");
    expect(view.getPathname()).toBe("/");
    expect(homes).toBe(1);
  });
});

it("opens Library after Delete, and Home then stands at the next story without a rebuild", async () => {
  const view = await start("/");
  const layout = (id: string, y: number) => fireEvent(screen.getByTestId(id), "layout", { nativeEvent: { layout: { x: 0, y, width: 390, height: 300 } } });
  ["one", "two", "three"].forEach((id, index) => layout(`feed-card-${id}`, index * 300));
  const list = screen.UNSAFE_getAllByType(FlatList)[0];
  fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y: 280 }, contentSize: { width: 390, height: 9000 }, layoutMeasurement: { width: 390, height: 800 } } });
  scrolls.mockClear();
  const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
  await press("Open Article two");
  const menu = systemMenu();
  await press("More actions");
  const question = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await act(async () => { menu.choose("Delete…"); });
  await act(async () => { question.mock.lastCall![2]!.find(button => button.text === "Delete")!.onPress!(); });
  await waitFor(() => expect(view.getPathname()).toBe("/library"));
  await press("Go back");
  expect(view.getPathname()).toBe("/");
  expect(screen.queryByText("Article two")).toBeNull();
  // Story three has moved up into the place of story two, so the list stays where it was.
  expect(scrolls).not.toHaveBeenCalled();
  expect(focus).toHaveBeenLastCalledWith("Open Article three");
  expect(homes).toBe(1);
  expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
});

describe("the menu on Search", () => {
  const menu = () => screen.getByRole("button", { name: "Go to Home" });
  /** The keyboard is up until its own hide event, which arrives after the tap. */
  const keyboard = () => jest.mocked(Keyboard.addListener).mock.calls.filter(([event]) => event === "keyboardDidShow").forEach(([, show]) => act(() => show({} as never)));

  it("leaves Search on the first tap while the keyboard is up", async () => {
    const listeners = jest.spyOn(Keyboard, "addListener");
    const view = await start("/");
    await press("Search all your saves");
    keyboard();
    await dolphin();
    expect(view.getPathname()).toBe("/");
    expect(homes).toBe(1);
    listeners.mockRestore();
  });

  it("sits above the Ask button only while there is one", async () => {
    await start("/search");
    const bottom = () => Math.max(...screen.UNSAFE_getAllByType(FloatingNavigation).map(node => node.props.bottom));
    const clear = bottom();
    await find("found");
    expect(menu()).toBeTruthy();
    expect(bottom()).toBe(clear);
    ask = "ready";
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Clear search" })); });
    await find("again");
    expect(await screen.findByRole("button", { name: "Ask your saves" })).toBeTruthy();
    expect(bottom()).toBeGreaterThanOrEqual(clear + 48);
  });
});
