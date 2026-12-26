import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { AccessibilityInfo, FlatList, Pressable, RefreshControl, Text } from "react-native";
import type { Bookmark, FeedItem } from "@cosmic-dolphin/api-client";
import HomeScreen from "../(tabs)/index";
import LibraryScreen from "../(tabs)/library";
import TabLayout from "../(tabs)/_layout";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useBookmarkActions } from "@/lib/bookmark-actions";
import { homeRemovals } from "@/lib/home-removals";
import { MobileAPI } from "@/lib/mobile-api";
import { systemMenu } from "@/test/system-menu";

const mockApp = { captures: { captures: [] as unknown[], revision: 0 }, user: { id: "reader", email: "reader@example.invalid" }, listeners: new Set<() => void>() };
const mockUse = (key: "captures" | "user") => jest.requireActual("react").useSyncExternalStore((listener: () => void) => { mockApp.listeners.add(listener); return () => mockApp.listeners.delete(listener); }, () => mockApp[key]);
const change = (next: Partial<typeof mockApp>) => act(async () => { Object.assign(mockApp, next); mockApp.listeners.forEach(listener => listener()); });
// Stands in for native handles: a node is known by what VoiceOver would say.
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/jest/mocks/RendererProxy"), findNodeHandle: (node?: { props: { accessibilityLabel?: string } }) => node?.props.accessibilityLabel ?? null,
}));
jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUse("user"), ownerEpoch: 0 }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ ...mockUse("captures"), save: jest.fn(), acknowledge: jest.fn(), drain: jest.fn(async () => {}) }) }));
jest.mock("@/hooks/useBookmarks", () => ({ useBookmarks: jest.fn() }));
jest.mock("@/lib/mobile-api", () => ({ nativeBookmark: (value: unknown) => value, MobileAPI: {
  feed: jest.fn(), counts: jest.fn(), resume: jest.fn(), sections: jest.fn(), collections: jest.fn(), read: jest.fn(), update: jest.fn(), notInterested: jest.fn(), archive: jest.fn(), processingTimeline: jest.fn(),
} }));

const bookmark = (id: string, overrides: Partial<Bookmark> = {}): Bookmark => ({ id, userId: "reader", title: `Article ${id}`, sourceUrl: `https://${id}.example/article`, createdAt: new Date(), updatedAt: new Date(), processingStatus: "completed", cosmicBriefSummary: `Summary ${id}`, likeCount: 0, isLikedByCurrentUser: false, ...overrides } as Bookmark);
const item = (id: string, overrides: Partial<Bookmark> = {}): FeedItem => ({ type: "own_save", bookmark: bookmark(id, overrides) });
const topic = (name: string, ids: string[]) => ({ kind: "topic", title: name, topic: name.toLowerCase(), matchingCount: 8, items: ids.map(id => item(id)) });
const recent = (ids: string[]) => ({ kind: "recent_saves", title: "Your last saves", items: ids.map(id => item(id)) });
const serve = (ids: string[], sections: unknown[] = []) => {
  jest.mocked(MobileAPI.feed).mockResolvedValue({ items: ids.map(id => item(id)) } as never);
  jest.mocked(MobileAPI.sections).mockResolvedValue(sections as never);
};

/** The reader's own controller, as the real screen creates it. */
function Reader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { controller } = useBookmarkActions("reader");
  const saved = bookmark(id);
  const act = (name: string, run: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={run}><Text>{name}</Text></Pressable>;
  return <><Text>{`Reading ${id}`}</Text>
    {act("Reader done", () => controller.done(saved, true))}
    {act("Reader later", () => controller.later(saved, new Date(Date.now() + 3600000)))}
    {act("Reader not for me", () => controller.reject({ type: "own_save", bookmark: saved }))}</>;
}
const pages = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  "(tabs)/_layout": TabLayout, "(tabs)/index": HomeScreen, "(tabs)/library": LibraryScreen,
  "(tabs)/capture": () => null, "(tabs)/profile": () => null, "(tabs)/explore": () => null,
  "bookmark/[id]": Reader, search: () => <Text>Search destination</Text>,
};
const home = async (first: string) => { const view = renderRouter(pages, { initialUrl: "/" }); await screen.findByText(first); return view; };
const blocks = () => (screen.UNSAFE_getAllByType(FlatList)[0].props.data as { key: string }[]).map(block => block.key);
const cards = (shelf: string) => within(screen.getByTestId(`home-shelf-${shelf}`)).getAllByRole("button").map(button => button.props.accessibilityLabel.split(",")[0]).filter((label: string) => label.startsWith("Article"));
const read = async (id: string) => {
  fireEvent.press(screen.getByRole("button", { name: new RegExp(`^(Open )?Article ${id}(,|$)`) }));
  await screen.findByText(`Reading ${id}`);
};
const press = async (name: string) => { await act(async () => { fireEvent.press(screen.getByRole("button", { name })); }); };
const back = async () => { await act(async () => { router.back(); }); };
const pull = async () => { await act(async () => { fireEvent(screen.UNSAFE_getAllByType(RefreshControl)[0], "refresh"); }); };
const done = async (id: string) => { await act(async () => { fireEvent(screen.getByRole("button", { name: `Open Article ${id}` }), "accessibilityAction", { nativeEvent: { actionName: "done" } }); }); };
const layout = (id: string, y: number, height: number) => fireEvent(screen.getByTestId(id), "layout", { nativeEvent: { layout: { x: 0, y, width: 390, height } } });
const scrollTo = (y: number) => {
  const list = screen.UNSAFE_getAllByType(FlatList)[0];
  fireEvent(list, "scrollBeginDrag");
  fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 9000 }, layoutMeasurement: { width: 390, height: 800 } } });
};
const scrolls = jest.spyOn(FlatList.prototype, "scrollToOffset").mockImplementation(() => {});
const lastScroll = () => scrolls.mock.lastCall?.[0].offset;

let menu: ReturnType<typeof systemMenu>;
beforeEach(async () => {
  menu = systemMenu();
  await AsyncStorage.clear(); jest.clearAllMocks(); homeRemovals.clear();
  Object.assign(mockApp, { captures: { captures: [], revision: 0 }, user: { id: "reader", email: "reader@example.invalid" } });
  jest.mocked(MobileAPI.counts).mockResolvedValue({ all: 9, unread: 9, archived: 0, inbox: 0, collections: [] } as never);
  jest.mocked(MobileAPI.resume).mockResolvedValue({ items: [] } as never);
  jest.mocked(MobileAPI.collections).mockResolvedValue([]);
  jest.mocked(MobileAPI.read).mockResolvedValue(undefined as never);
  jest.mocked(MobileAPI.update).mockResolvedValue({} as never);
  jest.mocked(MobileAPI.notInterested).mockResolvedValue(undefined as never);
  jest.mocked(useBookmarks).mockReturnValue({ bookmarks: [bookmark("two")], isLoading: false, refresh: jest.fn(async () => {}), loadMore: jest.fn() } as never);
});

describe("the held edition", () => {
  it("keeps its rows when Home is refocused and reads only progress and counts again", async () => {
    serve(["one", "two"], [recent(["a"])]); await home("Article one");
    serve(["new"]);
    jest.mocked(MobileAPI.resume).mockResolvedValue({ items: [{ bookmark: bookmark("half"), progress: { percent: 40 } }] } as never);
    await read("one"); await back();
    expect(await screen.findByText("Jump back in")).toBeTruthy();
    expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:one", "bookmark:two"]);
    expect(cards("recent_saves")).toEqual(["Article half", "Article a"]);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
    expect(MobileAPI.sections).toHaveBeenCalledTimes(1);
    expect(MobileAPI.counts).toHaveBeenCalledTimes(2);
  });

  it("drops a removed save in progress from Jump back in before progress is read again", async () => {
    jest.mocked(MobileAPI.resume).mockResolvedValue({ items: [{ bookmark: bookmark("half"), progress: { percent: 40 } }] } as never);
    serve(["one"], [recent(["a"])]); await home("Article one");
    expect(cards("recent_saves")).toEqual(["Article half", "Article a"]);
    await act(async () => { homeRemovals.record("reader", "half", "everywhere"); });
    expect(cards("recent_saves")).toEqual(["Article a"]);
    expect(screen.getByRole("button", { name: "Your last saves" })).toBeTruthy();
    expect(screen.queryByText("Jump back in")).toBeNull();
  });

  it("finishes a page that was loading when the reader opened a story", async () => {
    let finish!: (value: unknown) => void;
    serve(["one"]); jest.mocked(MobileAPI.feed).mockResolvedValueOnce({ items: [item("one")], nextCursor: "2" } as never).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }) as never);
    await home("Article one");
    fireEvent(screen.UNSAFE_getAllByType(FlatList)[0], "endReached");
    await read("one");
    await act(async () => finish({ items: [item("two")] }));
    await back();
    expect(blocks()).toEqual(["bookmark:one", "bookmark:two"]);
  });

  it("replaces everything on pull to refresh, and keeps everything when that fails", async () => {
    serve(["one"], [recent(["a"])]); await home("Article one");
    jest.mocked(MobileAPI.feed).mockRejectedValueOnce(new Error("offline"));
    jest.mocked(MobileAPI.sections).mockResolvedValue([recent(["b"])] as never);
    await pull();
    expect(await screen.findByText(/You’re offline/)).toBeTruthy();
    expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:one"]);
    expect(cards("recent_saves")).toEqual(["Article a"]);
    serve(["two"], [recent(["b"])]);
    await press("Try again");
    expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:two"]);
    expect(cards("recent_saves")).toEqual(["Article b"]);
    expect(screen.queryByText(/You’re offline/)).toBeNull();
  });

  it("opens the saved Home without a save removed since, when the next launch is offline", async () => {
    serve(["one", "two"], [recent(["a", "b"])]); const view = await home("Article one");
    await act(async () => { homeRemovals.record("reader", "one", "story"); homeRemovals.record("reader", "a", "everywhere"); });
    view.unmount();
    jest.mocked(MobileAPI.feed).mockRejectedValue(new Error("offline"));
    await home("Article two");
    expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:two"]);
    expect(cards("recent_saves")).toEqual(["Article b"]);
  });
});

describe("saves removed elsewhere", () => {
  const sections = () => [recent(["a", "b"]), topic("Tides", ["t1", "t2"])];

  it.each([
    ["Reader not for me", ["shelf:recent_saves", "shelf:tides", "bookmark:two", "bookmark:three"]],
    ["Reader done", ["shelf:recent_saves", "shelf:tides", "bookmark:two", "bookmark:three"]],
    ["Reader later", ["shelf:recent_saves", "shelf:tides", "bookmark:two", "bookmark:three"]],
  ])("%s takes the story off Home and moves nothing else", async (name, want) => {
    serve(["one", "two", "three"], sections()); await home("Article one");
    await read("one"); await press(name); await back();
    expect(blocks()).toEqual(want);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
  });

  it.each([["Reader done", ["Article t1", "Article t2"]], ["Reader not for me", ["Article t2"]]])("%s on a shelf card leaves %j", async (name, want) => {
    serve(["one"], sections()); await home("Article one");
    await read("t1"); await press(name); await back();
    expect(cards("tides")).toEqual(want);
  });

  it("brings a put-off save back on a refresh after its time", async () => {
    serve(["one", "two"]); await home("Article one");
    await read("one"); await press("Reader later"); await back();
    expect(blocks()).toEqual(["bookmark:two"]);
    jest.mocked(MobileAPI.feed).mockResolvedValue({ items: [item("one", { laterUntil: new Date(Date.now() - 1000) }), item("two")] } as never);
    await pull();
    expect(blocks()).toEqual(["bookmark:one", "bookmark:two"]);
  });

  it("puts an archived story back where it was when Library restores it", async () => {
    jest.mocked(MobileAPI.archive).mockImplementation(async (id, isArchived) => ({ ...bookmark(id), isArchived }) as never);
    serve(["one", "two", "three"]); await home("Article one");
    await act(async () => { router.push("/library"); });
    fireEvent.press(await screen.findByLabelText("Actions for Article two"));
    menu.choose("Archive save");
    await act(async () => {});
    await back();
    expect(blocks()).toEqual(["bookmark:one", "bookmark:three"]);
    await act(async () => { router.push("/library"); });
    fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    await act(async () => {});
    await back();
    expect(blocks()).toEqual(["bookmark:one", "bookmark:two", "bookmark:three"]);
  });

  it("restores a story that Home itself archived when Library restores it", async () => {
    serve(["one", "two"]); await home("Article one");
    fireEvent(screen.getByRole("button", { name: "Open Article one" }), "accessibilityAction", { nativeEvent: { actionName: "more" } });
    menu.choose("Not for me");
    await act(async () => {});
    expect(blocks()).toEqual(["bookmark:two"]);
    await read("two");
    await act(async () => { homeRemovals.follow({ id: "one", userId: "reader", isArchived: false }); });
    await back();
    expect(blocks()).toEqual(["bookmark:one", "bookmark:two"]);
  });
});

describe("removals on Home", () => {
  it("keeps a done topic story out of its shelf until a refresh, and one marked Not for me after it too", async () => {
    const shelves = () => [topic("Tides", ["two", "t1", "t2"])];
    serve(["one", "two", "three"], [topic("Tides", ["t1", "t2"])]); await home("Article one");
    await done("two");
    expect(blocks()).toEqual(["bookmark:one", "shelf:tides", "bookmark:three"]);
    expect(cards("tides")).toEqual(["Article t1", "Article t2"]);
    serve(["one", "three"], shelves());
    await pull();
    expect(cards("tides")).toEqual(["Article two", "Article t1", "Article t2"]);
    fireEvent(screen.getByRole("button", { name: "Open Article three" }), "accessibilityAction", { nativeEvent: { actionName: "more" } });
    menu.choose("Not for me");
    await act(async () => {});
    expect(blocks()).toEqual(["bookmark:one", "shelf:tides"]);
    serve(["one"], shelves());
    await pull();
    expect(blocks()).toEqual(["bookmark:one", "shelf:tides"]);
  });

  it("refills once, keeps the last done story hidden until Undo, and anchors shelves on returned stories", async () => {
    serve(["last"]); await home("Article last");
    serve(["r1", "r2", "r3", "r4"], [topic("Tides", ["t1", "t2"]), topic("Birds", ["b1", "b2"])]);
    await done("last");
    await screen.findByText("Article r1");
    const refilled = ["bookmark:r1", "shelf:tides", "bookmark:r2", "bookmark:r3", "shelf:birds", "bookmark:r4"];
    expect(blocks()).toEqual(refilled);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(2);
    await press("Undo");
    expect(blocks()).toEqual(["bookmark:last", ...refilled]);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(2);
  });

  it("refills when the reader takes the last story", async () => {
    serve(["last"]); await home("Article last");
    serve(["fresh"]);
    await read("last"); await press("Reader done"); await back();
    expect(await screen.findByText("Article fresh")).toBeTruthy();
    expect(blocks()).toEqual(["bookmark:fresh"]);
  });
});

describe("finished captures", () => {
  const pending = () => ({ type: "pending", bookmark: bookmark("new", { processingStatus: "processing" }) });
  const finish = (status = "completed") => jest.mocked(MobileAPI.processingTimeline).mockResolvedValue({ events: [], pollAfterMs: 9999, bookmark: bookmark("new", { processingStatus: status as never }) } as never);

  it("says Saved in the strip and leaves the stories alone until a refresh", async () => {
    finish(); serve([]);
    jest.mocked(MobileAPI.feed).mockResolvedValueOnce({ items: [pending(), item("one")] } as never);
    await home("Article one");
    expect(await screen.findByText("Saved privately to your Library")).toBeTruthy();
    expect(blocks()).toEqual(["bookmark:one"]);
    expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
    serve(["new", "one"]); await pull();
    expect(screen.queryByText("Saved privately to your Library")).toBeNull();
    expect(blocks()).toEqual(["bookmark:new", "bookmark:one"]);
  });

  it("joins at once when Home shows no story", async () => {
    finish(); serve(["new"]);
    jest.mocked(MobileAPI.feed).mockResolvedValueOnce({ items: [pending()] } as never);
    renderRouter(pages, { initialUrl: "/" });
    expect(await screen.findByRole("button", { name: "Open Article new" })).toBeTruthy();
  });

  it.each([[["one"], 1], [[], 2]])("a capture that finishes in this app over stories %j reads the feed %s times", async (ids, reads) => {
    serve(ids as string[]); renderRouter(pages, { initialUrl: "/" });
    await screen.findByText(ids.length ? "Article one" : "You’re caught up for now.");
    await change({ captures: { captures: [], revision: 1 } });
    await waitFor(() => expect(MobileAPI.feed).toHaveBeenCalledTimes(reads as number));
  });
});

describe("the return position", () => {
  const measure = (ids: string[], height = 300) => ids.forEach((id, index) => layout(id, index * height, height));
  const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});

  it("puts the next story where the removed one was, and focuses it", async () => {
    serve(["one", "two", "three"], [topic("Tides", ["t1", "t2"])]); await home("Article one");
    measure(["feed-card-one", "home-shelf-tides", "feed-card-two", "feed-card-three"]);
    scrollTo(50);
    await read("one"); await press("Reader not for me");
    // Story one stood 50 above the top. Story two is at 300 once it is gone, past the shelf.
    expect(lastScroll()).toBe(350);
    focus.mockClear();
    await back(); await act(async () => { jest.advanceTimersByTime(500); });
    expect(focus).toHaveBeenLastCalledWith("Open Article two");
  });

  it("focuses the opened card again, and the next card when that one was removed", async () => {
    serve(["one"], [recent(["a", "b", "c"])]); await home("Article one");
    await read("b"); await back(); await act(async () => { jest.advanceTimersByTime(500); });
    expect(focus).toHaveBeenLastCalledWith("Article b, b.example, just now, New");
    await read("b"); await press("Reader not for me"); await back(); await act(async () => { jest.advanceTimersByTime(500); });
    expect(focus).toHaveBeenLastCalledWith("Article c, c.example, just now, New");
  });

  it("moves focus on when a slow removal finishes after Back", async () => {
    let finish!: () => void;
    jest.mocked(MobileAPI.update).mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }) as never);
    serve(["one", "two"]); await home("Article one");
    await read("one"); await press("Reader not for me"); await back(); await act(async () => { jest.advanceTimersByTime(500); });
    expect(focus).toHaveBeenLastCalledWith("Open Article one");
    await act(async () => { finish(); }); await act(async () => { jest.advanceTimersByTime(500); });
    expect(blocks()).toEqual(["bookmark:two"]);
    expect(focus).toHaveBeenLastCalledWith("Open Article two");
  });

  it("falls back to the previous story after the last one", async () => {
    serve(["one", "two"]); await home("Article one");
    measure(["feed-card-one", "feed-card-two"]); scrollTo(200);
    await read("two"); await press("Reader done");
    expect(lastScroll()).toBe(0);
    expect(blocks()).toEqual(["bookmark:one"]);
  });

  it("holds the opened story still when a progress strip appears above it", async () => {
    serve(["one", "two"]); await home("Article one");
    measure(["feed-card-one", "feed-card-two"]); scrollTo(250);
    await read("two"); await back();
    layout("feed-card-two", 440, 300);
    expect(lastScroll()).toBe(390);
    scrollTo(500); scrolls.mockClear();
    layout("feed-card-two", 300, 300);
    expect(scrolls).not.toHaveBeenCalled();
  });

  it("holds the first story on screen when Library archives one above it", async () => {
    serve(["one", "two", "three"]); await home("Article one");
    measure(["feed-card-one", "feed-card-two", "feed-card-three"]); scrollTo(700);
    await act(async () => { router.push("/search"); });
    await screen.findByText("Search destination");
    await act(async () => { homeRemovals.record("reader", "one", "everywhere"); });
    expect(lastScroll()).toBe(400);
  });

  it("goes to the top from the drawer's Home item", async () => {
    serve(["one"]); await home("Article one"); scrollTo(900);
    await press("Open navigation"); await press("Home");
    expect(lastScroll()).toBe(0);
  });
});

it("shows only the new owner's rows and forgets the old owner's removals", async () => {
  serve(["one", "two"]); await home("Article one");
  await done("one");
  expect(homeRemovals.of("reader").size).toBe(1);
  serve(["theirs"]);
  await change({ user: { id: "other", email: "other@example.invalid" } });
  expect(await screen.findByText("Article theirs")).toBeTruthy();
  expect(blocks()).toEqual(["bookmark:theirs"]);
  expect(homeRemovals.of("reader").size).toBe(0);
});
