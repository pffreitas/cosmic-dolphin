import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { FlatList, RefreshControl, Text } from "react-native";
import HomeScreen from "../(tabs)/index";
import { MobileAPI } from "@/lib/mobile-api";
import type { Bookmark, FeedItem } from "@cosmic-dolphin/api-client";
const mockSave = jest.fn(async () => "capture");
const mockFresh = jest.fn();
const mockAcknowledge = jest.fn();
jest.mock('@/contexts/SearchContext', () => ({ useNativeSearch: () => ({ controller: { fresh: mockFresh } }) }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "reader", email: "reader@example.invalid", user_metadata: { full_name: "Paulo Freitas" } } }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ captures: [], save: mockSave, confirm: jest.fn(), acknowledge: mockAcknowledge, revision: 0, drain: jest.fn(async () => {}) }) }));
jest.mock("@/lib/mobile-api", () => ({ nativeBookmark: (value: unknown) => value, MobileAPI: {
  feed: jest.fn(), picks: jest.fn(), counts: jest.fn(), resume: jest.fn(), sections: jest.fn(), collections: jest.fn(), like: jest.fn(), saveRecommendation: jest.fn(), comments: jest.fn(), comment: jest.fn(), digestLike: jest.fn(), digestShare: jest.fn(), read: jest.fn(), update: jest.fn(), notInterested: jest.fn(),
} }));
const bookmark = (id: string, overrides: Partial<Bookmark> = {}): Bookmark => ({ id, userId: "reader", title: `Article ${id}`, sourceUrl: `https://${id}.example/article`, createdAt: new Date(), updatedAt: new Date(), processingStatus: "completed", cosmicBriefSummary: `Summary ${id}`, metadata: { readingTime: 5 }, likeCount: 0, isLikedByCurrentUser: false, ...overrides } as Bookmark);
const item = (id: string, overrides: Partial<FeedItem> = {}): FeedItem => ({ type: "own_save", bookmark: bookmark(id), ...overrides });
function home() { return renderRouter({ index: HomeScreen, library: () => <Text>Library destination</Text>, save: () => <Text>Save destination</Text>, search: () => <Text>Search destination</Text>, explore: () => <Text>Explore destination</Text>, "bookmark/[id]": () => <Text>Bookmark destination</Text>, "reader/[id]": () => <Text>Reader destination</Text> }); }
beforeEach(async () => {
  await AsyncStorage.clear(); jest.clearAllMocks();
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("lead"), item("row")], computedAt: new Date() });
  (MobileAPI.counts as jest.Mock).mockResolvedValue({ all: 2, unread: 2, archived: 0, inbox: 0, collections: [] });
  (MobileAPI.resume as jest.Mock).mockResolvedValue({ items: [] });
  (MobileAPI.sections as jest.Mock).mockResolvedValue([]);
  (MobileAPI.collections as jest.Mock).mockResolvedValue([]);
});
const blocks = () => (screen.UNSAFE_getByType(FlatList).props.data as { key: string }[]).map(block => block.key);
it("opens on the Stream with no greeting, date, scope copy or tabs", async () => {
  home();
  expect(await screen.findByText("Article lead")).toBeTruthy();
  expect(screen.queryByRole("header", { name: /Good / })).toBeNull();
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.queryByText(/Ranked for what/)).toBeNull();
  expect(screen.getByText("That’s everything for now.")).toBeTruthy();
  expect(screen.queryByText(/Back to top/)).toBeNull();
  expect(MobileAPI.picks).not.toHaveBeenCalled();
});
it("keeps all ranked items, without the old ten-item cap", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: Array.from({ length: 15 }, (_, n) => item(String(n))), computedAt: new Date() });
  home();
  expect(await screen.findByText("Article 0")).toBeTruthy();
  expect(blocks()).toHaveLength(15);
  expect(blocks()[14]).toBe("bookmark:14");
  expect(screen.queryByText("More for you")).toBeNull();
});
it("leads with five recent saves, whose heading opens Library, and skips them in the stories", async () => {
  (MobileAPI.sections as jest.Mock).mockResolvedValue([{ kind: "recent_saves", title: "Your last saves",
    items: ["lead", "b", "c", "d", "e", "f"].map(id => item(id)) }]);
  home();
  const shelf = within(await screen.findByTestId("home-shelf-recent_saves"));
  expect(shelf.getByLabelText("Browse Your last saves")).toBeTruthy();
  expect(shelf.getAllByRole("button").map(button => button.props.accessibilityLabel.split(",")[0])).toEqual(["Your last saves", "Article lead", "Article b", "Article c", "Article d", "Article e"]);
  expect(shelf.queryByText("Summary lead")).toBeNull();
  expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:row"]);
  fireEvent.press(shelf.getByRole("button", { name: "Your last saves" }));
  expect(await screen.findByText("Library destination")).toBeTruthy();
});
it("places topic shelves after the first and third stories with their counts and openers", async () => {
  const topic = (name: string, ids: string[]) => ({ kind: "topic", title: name, topic: name.toLowerCase(), matchingCount: 8, items: ids.map(id => item(id)) });
  (MobileAPI.sections as jest.Mock).mockResolvedValue([topic("Tides", ["t1", "t2"]), topic("Birds", ["b1", "b2"])]);
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: ["1", "2", "3", "4"].map(id => item(id)) });
  home();
  const shelf = within(await screen.findByTestId("home-shelf-tides"));
  expect(blocks()).toEqual(["bookmark:1", "shelf:tides", "bookmark:2", "bookmark:3", "shelf:birds", "bookmark:4"]);
  expect(shelf.getByRole("header", { name: "Tides" })).toBeTruthy();
  expect(shelf.getByText("Based on 8 saves")).toBeTruthy();
  expect(shelf.getByText("Summary t1")).toBeTruthy();
  fireEvent.press(shelf.getByRole("button", { name: /^Article t1/ }));
  expect(await screen.findByText("Bookmark destination")).toBeTruthy();
});
it("gives a topic tile with no picture, or a broken one, the same cover", async () => {
  (MobileAPI.sections as jest.Mock).mockResolvedValue([{ kind: "topic", title: "Tides", topic: "tides", items: [item("bare"), item("broken", { image: "https://broken.example/hero.jpg" })] }]);
  home();
  const tile = async (id: string) => within(within(await screen.findByTestId("home-shelf-tides")).getByRole("button", { name: new RegExp(`^Article ${id}`) }));
  expect((await tile("bare")).getByTestId("source-cover", { includeHiddenElements: true })).toBeTruthy();
  fireEvent((await tile("broken")).getByTestId("home-hero", { includeHiddenElements: true }), "error");
  expect((await tile("broken")).getByTestId("source-cover", { includeHiddenElements: true })).toBeTruthy();
});
it("shows failed and private recent saves as plain tiles", async () => {
  (MobileAPI.sections as jest.Mock).mockResolvedValue([{ kind: "recent_saves", title: "Your last saves", items: [
    item("bad", { bookmark: bookmark("bad", { processingStatus: "failed" }) }), item("mine", { bookmark: bookmark("mine", { isPrivateLink: true }) }),
  ] }]);
  home();
  const shelf = within(await screen.findByTestId("home-shelf-recent_saves"));
  expect(shelf.getByRole("button", { name: "Article bad, bad.example, just now" })).toBeTruthy();
  expect(shelf.getByRole("button", { name: "Article mine, mine.example, just now" })).toBeTruthy();
  expect(shelf.queryByText(/couldn't read/)).toBeNull();
});
it("keeps the Stream when the shelves fail", async () => {
  (MobileAPI.sections as jest.Mock).mockRejectedValue(new Error("shelves"));
  home();
  expect(await screen.findByText("Article lead")).toBeTruthy();
  expect(blocks()).toEqual(["bookmark:lead", "bookmark:row"]);
  expect(screen.queryByText(/could not be loaded/)).toBeNull();
});
it("paginates and deduplicates reappearing saves", async () => {
  (MobileAPI.feed as jest.Mock).mockImplementation((_scope, cursor) => Promise.resolve(cursor ? { items: [item("lead"), item("next")] } : { items: [item("lead")], nextCursor: "next", computedAt: new Date() }));
  home(); await screen.findByText("Article lead");
  fireEvent(screen.UNSAFE_getByType(FlatList), "endReached");
  await screen.findByText("Article next");
  expect(screen.getAllByText("Article lead")).toHaveLength(1);
  expect(MobileAPI.feed).toHaveBeenCalledWith("for_you", "next");
});
it("keeps paging when a page adds no visible story", async () => {
  (MobileAPI.feed as jest.Mock).mockImplementation((_scope, cursor) => Promise.resolve(!cursor ? { items: [item("lead")], nextCursor: "2" }
    : cursor === "2" ? { items: [item("lead")], nextCursor: "3" } : { items: [item("fresh")] }));
  home(); await screen.findByText("Article lead");
  await act(async () => { fireEvent(screen.UNSAFE_getByType(FlatList), "endReached"); });
  expect(await screen.findByText("Article fresh")).toBeTruthy();
  expect(blocks()).toEqual(["bookmark:lead", "bookmark:fresh"]);
});
it("retries only a failed later page, and keeps what is shown", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValueOnce({ items: [item("lead")], nextCursor: "2" }).mockRejectedValueOnce(new Error("page")).mockResolvedValue({ items: [item("next")] });
  home(); await screen.findByText("Article lead");
  await act(async () => { fireEvent(screen.UNSAFE_getByType(FlatList), "endReached"); });
  await screen.findByText("The next reading lists could not be loaded. Try again.");
  expect(screen.getByText("Article lead")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Article next")).toBeTruthy();
  expect(screen.getByText("Article lead")).toBeTruthy();
  expect(MobileAPI.feed).toHaveBeenLastCalledWith("for_you", "2");
  expect(screen.queryByText(/could not be loaded/)).toBeNull();
});
it("retries a failed first load", async () => {
  (MobileAPI.feed as jest.Mock).mockRejectedValueOnce(new Error("first")).mockResolvedValue({ items: [item("lead")] });
  home();
  await screen.findByText(/could not be loaded/);
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Article lead")).toBeTruthy();
  expect(screen.queryByText(/could not be loaded/)).toBeNull();
});
describe("Jump back in", () => {
  const DAY = 86400000;
  const resume = (id: string, percent: number, overrides: Partial<Bookmark> = {}, image?: string) => ({ bookmark: bookmark(id, overrides), progress: { bookmarkId: id, percent, updatedAt: new Date() }, image });
  const serve = (recent: FeedItem[], reading: ReturnType<typeof resume>[]) => {
    (MobileAPI.sections as jest.Mock).mockResolvedValue(recent.length ? [{ kind: "recent_saves", title: "Your last saves", items: recent }] : []);
    (MobileAPI.resume as jest.Mock).mockResolvedValue({ items: reading });
  };
  const shelf = async () => within(await screen.findByTestId("home-shelf-recent_saves"));
  const card = (id: string) => screen.getByRole("button", { name: new RegExp(`^Article ${id},`) });

  it("leads the recent shelf with three saves in progress, then the newest it does not repeat", async () => {
    serve(["b", "c", "d"].map(id => item(id)), [resume("b", 60), resume("x", 10), resume("y", 20), resume("z", 30)]);
    home();
    const recent = await shelf();
    expect(recent.getAllByRole("button").map(button => button.props.accessibilityLabel.split(",")[0])).toEqual(["Jump back in", "Article b", "Article x", "Article y", "Article c", "Article d"]);
    expect(recent.getByText("3 in progress · 2 newest")).toBeTruthy();
    expect(recent.getByLabelText("Browse Jump back in")).toBeTruthy();
    fireEvent.press(recent.getByRole("button", { name: "Jump back in" }));
    expect(await screen.findByText("Library destination")).toBeTruthy();
  });

  it("keeps the server's heading, with no count, when nothing is in progress", async () => {
    serve([item("b")], []);
    home();
    const recent = await shelf();
    expect(recent.getByRole("button", { name: "Your last saves" })).toBeTruthy();
    expect(recent.queryByText(/in progress|newest/)).toBeNull();
  });

  it("takes the recent shelf's place when the server sent no recent saves", async () => {
    serve([], [resume("x", 10)]);
    home(); await screen.findByText("Article lead");
    expect(blocks()).toEqual(["shelf:recent_saves", "bookmark:lead", "bookmark:row"]);
    const recent = await shelf();
    expect(recent.getByRole("button", { name: "Jump back in" })).toBeTruthy();
    expect(recent.getByText("1 in progress")).toBeTruthy();
    expect(screen.queryByText("Pick up where you left off")).toBeNull();
  });

  it("says what is left of a save in progress, and whether the others are new, read or how long they take", async () => {
    const ago = (days: number) => new Date(Date.now() - days * DAY);
    serve([
      item("read", { bookmark: bookmark("read", { readAt: ago(1), createdAt: ago(2) }) }),
      item("old", { bookmark: bookmark("old", { createdAt: ago(3), metadata: { readingTime: 7 } }) }),
      item("fresh", { bookmark: bookmark("fresh", { metadata: {} }) }),
      item("failed", { bookmark: bookmark("failed", { processingStatus: "failed" }), image: "https://failed.example/hero.jpg" }),
    ], [resume("timed", 60), resume("untimed", 40, { metadata: {} })]);
    home(); await shelf();
    expect(card("timed").props.accessibilityLabel).toBe("Article timed, timed.example, just now, 2 min left · 60% read");
    expect(within(card("timed")).getByText("2 min left · 60% read")).toBeTruthy();
    expect(within(card("untimed")).getByText("40% read")).toBeTruthy();
    expect(within(card("read")).getByText("Read")).toBeTruthy();
    expect(within(card("read")).queryByText("New")).toBeNull();
    expect(within(card("old")).getByText("7 min read")).toBeTruthy();
    expect(within(card("old")).queryByText("New")).toBeNull();
    expect(card("fresh").props.accessibilityLabel).toBe("Article fresh, fresh.example, just now, New");
    expect(within(card("fresh")).getByText("New")).toBeTruthy();
    expect(card("failed").props.accessibilityLabel).toBe("Article failed, failed.example, just now");
    expect(within(card("failed")).getByTestId("source-cover", { includeHiddenElements: true })).toBeTruthy();
    expect(within(card("failed")).queryByTestId("home-hero", { includeHiddenElements: true })).toBeNull();
  });

  it("shows the server's picture, and the source's initial and name when there is none or it fails", async () => {
    serve([item("pictured", { image: "https://pictured.example/hero.jpg" }), item("plain")], [resume("reading", 30, {}, "https://reading.example/hero.jpg")]);
    home(); await shelf();
    const hero = within(card("pictured")).getByTestId("home-hero", { includeHiddenElements: true });
    expect(hero.props.source).toEqual({ uri: "https://pictured.example/hero.jpg" });
    expect(within(card("pictured")).getByText("New", { includeHiddenElements: true })).toBeTruthy();
    expect(within(card("reading")).getByTestId("home-hero", { includeHiddenElements: true }).props.source).toEqual({ uri: "https://reading.example/hero.jpg" });
    const panel = within(within(card("plain")).getByTestId("source-cover", { includeHiddenElements: true }));
    expect(panel.getByText("P", { includeHiddenElements: true })).toBeTruthy();
    expect(panel.getByText("plain.example", { includeHiddenElements: true })).toBeTruthy();
    fireEvent(hero, "error");
    expect(within(card("pictured")).getByTestId("source-cover", { includeHiddenElements: true })).toBeTruthy();
  });

  it("gives a source the colour of its domain, whatever name its page uses", async () => {
    const named = (id: string, siteName?: string) => item(id, { bookmark: bookmark(id, { sourceUrl: `https://tides.example/${id}`, metadata: siteName ? { openGraph: { siteName } } : {} } as Partial<Bookmark>) });
    serve([named("named", "Harbour News"), named("bare")], []);
    home(); await shelf();
    const colour = (id: string) => within(card(id)).getByTestId("source-cover", { includeHiddenElements: true }).props.style.backgroundColor;
    expect(colour("named")).toBe(colour("bare"));
    // The letter is the domain's too: "Harbour News" lives at tides.example, and so does the bare link.
    expect(within(card("named")).getByText("T", { includeHiddenElements: true })).toBeTruthy();
  });

  it("opens a save in progress in the reader", async () => {
    serve([item("c")], [resume("x", 10)]);
    const route = home(); await shelf();
    fireEvent.press(card("x"));
    expect(await screen.findByText("Reader destination")).toBeTruthy();
    expect(route.getPathname()).toBe("/reader/x");
  });

  it("opens a newest save in its bookmark detail", async () => {
    serve([item("c")], [resume("x", 10)]);
    const route = home(); await shelf();
    fireEvent.press(card("c"));
    expect(await screen.findByText("Bookmark destination")).toBeTruthy();
    expect(route.getPathname()).toBe("/bookmark/c");
  });
});
it("puts server-pending saves into Saving now and acknowledges only finished ones", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("pending", { type: "pending", bookmark: bookmark("pending", { processingStatus: "processing" }) }), item("lead")] });
  home(); await screen.findByText("Article lead");
  expect(screen.getByText("Article pending")).toBeTruthy();
  expect(mockAcknowledge).toHaveBeenCalledWith(["lead"]);
  expect(screen.queryByTestId("feed-card-pending")).toBeNull();
});
it("keeps the ranking reason server-side: Home shows neither it nor a disclosure", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("lead", { rankingReason: "The exact server-written reason." })] });
  home(); await screen.findByText("Article lead");
  expect(screen.queryByText("The exact server-written reason.")).toBeNull();
  expect(screen.queryByRole("button", { name: "Why this appeared" })).toBeNull();
});
it("opens global Search from one header action while Save stays separate", async () => {
  const route = home(); await screen.findByText("Article lead");
  expect(screen.queryByLabelText("Paste a link to save it, or search your library")).toBeNull();
  expect(screen.getByText("Search your saves")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Search all your saves"));
  expect(mockFresh).toHaveBeenCalledTimes(1);
  await screen.findByText("Search destination");
  expect(route.getPathnameWithParams()).toBe("/search?from=home");
  expect(mockSave).not.toHaveBeenCalled();
});
it("validates the first-save field, then submits the URL through the real capture boundary", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [] });
  (MobileAPI.counts as jest.Mock).mockResolvedValue({ all: 0, archived: 0 });
  home(); await screen.findByText("Save your first link.");
  fireEvent.press(screen.getByRole("button", { name: "Save link" }));
  expect(screen.getByText(/That doesn’t look like a link/)).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText("Link to save"), "example.com/article");
  fireEvent.press(screen.getByRole("button", { name: "Save link" }));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ sourceUrl: "https://example.com/article" })));
});
it("says Home is caught up under the recent shelf, with the compact save form", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [] });
  (MobileAPI.sections as jest.Mock).mockResolvedValue([{ kind: "recent_saves", title: "Your last saves", items: [item("lead")] }]);
  home(); await screen.findByText("You’re caught up for now.");
  expect(screen.getByText("Article lead")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Save link" })).toBeTruthy();
  expect(screen.queryByText("That’s everything for now.")).toBeNull();
});
it("saves a followed story in place", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("shared", { type: "followed_save", bookmark: bookmark("shared", { userId: "stranger", shareSlug: "slug" }) })] });
  (MobileAPI.saveRecommendation as jest.Mock).mockResolvedValue(bookmark("copy"));
  home(); await screen.findByText("Article shared");
  fireEvent.press(screen.getByRole("button", { name: "Save" }));
  const saved = await screen.findByRole("button", { name: "Saved" });
  expect(saved.props.accessibilityState.selected).toBe(true);
  expect(blocks()).toEqual(["bookmark:shared"]);
  expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
});
it("retains cached feed on refresh failure and disables network social actions", async () => {
  home(); await screen.findByText("Article lead");
  (MobileAPI.feed as jest.Mock).mockRejectedValue(new Error("offline"));
  fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh");
  await screen.findByText(/You’re offline/);
  expect(screen.getByText("Article lead")).toBeTruthy();
  expect(within(screen.getByTestId("feed-card-lead")).getByRole("button", { name: "Like on Article lead" }).props.accessibilityState.disabled).toBe(true);
});
it("rolls back a failed like instead of inventing social state", async () => {
  (MobileAPI.like as jest.Mock).mockRejectedValue(new Error("offline"));
  home(); await screen.findByText("Article lead");
  fireEvent.press(screen.getByRole("button", { name: "Like on Article lead" }));
  await screen.findByText("Couldn't update that like.");
  expect(MobileAPI.like).toHaveBeenCalledWith("lead", true, "reader");
  expect(screen.getByRole("button", { name: "Like on Article lead" }).props.accessibilityState.selected).toBe(false);
});
it("keeps a comment count read after a slow refresh was asked for, and takes the next refresh's", async () => {
  const said = (id: string) => ({ id, bookmarkId: "lead", body: id, author: { id: "other", name: "Ada" }, createdAt: new Date(), updatedAt: new Date(), isEdited: false, isDeleted: false, isOwn: false, canEdit: false });
  const feed = (commentCount: number) => ({ items: [item("lead", { bookmark: bookmark("lead", { commentCount }) })], computedAt: new Date() });
  const pull = () => act(async () => { screen.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
  const count = () => screen.getByRole("button", { name: "Comments on Article lead" });
  (MobileAPI.feed as jest.Mock).mockResolvedValue(feed(1));
  (MobileAPI.comments as jest.Mock).mockResolvedValue({ comments: [said("c1"), said("c2")] });
  home(); await screen.findByText("Article lead");
  let land!: (value: unknown) => void;
  (MobileAPI.feed as jest.Mock).mockReturnValueOnce(new Promise(resolve => { land = resolve; }));
  await pull();
  fireEvent.press(count());
  await screen.findByText("2 comments");
  await act(async () => { land(feed(1)); });
  expect(count()).toHaveTextContent("2");
  (MobileAPI.feed as jest.Mock).mockResolvedValue(feed(5));
  await pull();
  await waitFor(() => expect(count()).toHaveTextContent("5"));
});
it("opens comments over the feed on request, posts as the owner and closes in place", async () => {
  const existing = { id: "c1", bookmarkId: "lead", body: "First thought", author: { id: "other", name: "Ada" }, createdAt: new Date(), updatedAt: new Date(), isEdited: false, isDeleted: false, isOwn: false, canEdit: false };
  (MobileAPI.comments as jest.Mock).mockResolvedValue({ comments: [existing] });
  (MobileAPI.comment as jest.Mock).mockImplementation(async () => {
    const posted = { ...existing, id: "c2", body: "Reply" };
    (MobileAPI.comments as jest.Mock).mockResolvedValue({ comments: [existing, posted] });
    return posted;
  });
  home(); await screen.findByText("Article lead");
  expect(MobileAPI.comments).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "Comments on Article lead" }));
  expect(await screen.findByText("First thought")).toBeTruthy();
  expect(screen.getByText("1 comment")).toBeTruthy();
  expect(MobileAPI.comments).toHaveBeenCalledWith("lead", "reader");
  fireEvent.changeText(screen.getByLabelText("Your comment"), "  Reply ");
  fireEvent.press(screen.getByRole("button", { name: "Post comment" }));
  await waitFor(() => expect(MobileAPI.comment).toHaveBeenCalledWith("lead", "Reply", "reader"));
  await waitFor(() => expect(MobileAPI.comments).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText("Your comment").props.value).toBe("");
  fireEvent.press(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByText("First thought")).toBeNull());
  expect(screen.queryByText("Bookmark destination")).toBeNull();
  // The card agrees with the conversation it just closed.
  expect(screen.getByRole("button", { name: "Comments on Article lead" })).toHaveTextContent("2");
});

it("keeps digest likes owner-bound, rolls back a failure, and offers no Comment, Save or Share", async () => {
  const digest = { id: "digest", title: "Across your saves", summary: "A sourced connection.", keyPoints: [], sources: [], coherence: 0.8, createdAt: new Date(), likeCount: 6, isLikedByCurrentUser: false, isPublic: true, shareUrl: "https://example.invalid/digest" };
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [{ type: "digest", digest }], computedAt: new Date() });
  (MobileAPI.digestLike as jest.Mock).mockRejectedValue(new Error("offline"));
  home(); await screen.findByText("Across your saves");
  fireEvent.press(screen.getByRole("button", { name: "Like on Across your saves" }));
  await screen.findByText("Couldn't update that like.");
  expect(MobileAPI.digestLike).toHaveBeenCalledWith("digest", true, "reader");
  expect(within(screen.getByRole("button", { name: "Like on Across your saves" })).getByText("6")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Like on Across your saves" }).props.accessibilityState.selected).toBe(false);
  expect(screen.queryByRole("button", { name: /^Comments on Across/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save digest" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Share on Across/ })).toBeNull();
  expect(MobileAPI.digestShare).not.toHaveBeenCalled();
});

it("shows public reading for a zero-library account instead of first-save onboarding", async () => {
  (MobileAPI.counts as jest.Mock).mockResolvedValue({ all: 0, archived: 0 });
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("public", { type: "followed_save", bookmark: bookmark("public", { userId: "stranger", shareSlug: "publicslug" }) })] });
  home(); await screen.findByText("Article public");
  expect(screen.queryByText("Save your first link.")).toBeNull();
});
it("waits for last-card acknowledgement, refills once without a tail, and preserves Undo", async () => {
  let acknowledge!: () => void;
  (MobileAPI.feed as jest.Mock).mockResolvedValueOnce({ items: [item("last")] }).mockResolvedValue({ items: [item("recovered")] });
  (MobileAPI.read as jest.Mock).mockImplementationOnce(() => new Promise<void>(resolve => { acknowledge = resolve; })).mockResolvedValue(undefined);
  home(); await screen.findByText("Article last");
  fireEvent(screen.getByRole("button", { name: "Open Article last" }), "accessibilityAction", { nativeEvent: { actionName: "done" } });
  await waitFor(() => expect(acknowledge).toBeDefined());
  expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
  await act(async () => acknowledge());
  await screen.findByText("Article recovered");
  expect(MobileAPI.feed).toHaveBeenCalledTimes(2);
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  await screen.findByText("Article last");
  expect(screen.getAllByText("Article last")).toHaveLength(1);
  expect(MobileAPI.feed).toHaveBeenCalledTimes(2);
});
it("restores the last card after a failed write without requesting another edition", async () => {
  (MobileAPI.feed as jest.Mock).mockResolvedValue({ items: [item("last")] });
  (MobileAPI.read as jest.Mock).mockRejectedValue(new Error("offline"));
  home(); await screen.findByText("Article last");
  fireEvent(screen.getByRole("button", { name: "Open Article last" }), "accessibilityAction", { nativeEvent: { actionName: "done" } });
  await screen.findByText("Change was not saved. Check your connection.");
  expect(screen.getByText("Article last")).toBeTruthy();
  expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
});
it.each([false, true])("waits for independent removals in reverse completion order, earlier failure=%s", async failure => {
  let finishA!: () => void;
  let finishB!: () => void;
  (MobileAPI.read as jest.Mock).mockImplementation((id: string) => new Promise<void>((resolve, reject) => {
    if (id === "lead") finishA = () => failure ? reject(new Error("offline")) : resolve();
    else finishB = resolve;
  }));
  (MobileAPI.feed as jest.Mock).mockResolvedValueOnce({ items: [item("lead"), item("row")] }).mockResolvedValue({ items: [item("recovered")] });
  home(); await screen.findByText("Article lead");
  for (const id of ["lead", "row"]) fireEvent(screen.getByRole("button", { name: `Open Article ${id}` }), "accessibilityAction", { nativeEvent: { actionName: "done" } });
  await waitFor(() => expect(finishB).toBeDefined());
  await act(async () => finishB());
  expect(MobileAPI.feed).toHaveBeenCalledTimes(1);
  await act(async () => finishA());
  await screen.findByText(failure ? "Article lead" : "Article recovered");
  expect(MobileAPI.feed).toHaveBeenCalledTimes(failure ? 1 : 2);
  expect(screen.queryByText("Article row")).toBeNull();
});
it("fences a held refill after Undo starts a newer action", async () => {
  let finish!: (value: unknown) => void;
  (MobileAPI.feed as jest.Mock).mockResolvedValueOnce({ items: [item("last")] }).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  (MobileAPI.read as jest.Mock).mockResolvedValue(undefined);
  home(); await screen.findByText("Article last");
  fireEvent(screen.getByRole("button", { name: "Open Article last" }), "accessibilityAction", { nativeEvent: { actionName: "done" } });
  await waitFor(() => expect(finish).toBeDefined());
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  await screen.findByText("Article last");
  await act(async () => finish({ items: [item("stale")] }));
  expect(screen.getByText("Article last")).toBeTruthy();
  expect(screen.queryByText("Article stale")).toBeNull();
  expect(MobileAPI.feed).toHaveBeenCalledTimes(2);
});
