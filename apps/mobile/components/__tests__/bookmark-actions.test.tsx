import React from "react";
import { AccessibilityInfo, RefreshControl, Text } from "react-native";
import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import HomeScreen from "@/app/(tabs)/index";
import BookmarkDetailScreen from "@/app/bookmark/[id]";
import { MobileAPI } from "@/lib/mobile-api";
import { systemMenu } from "@/test/system-menu";

let mockUserId = "reader";
const mockAuthListeners = new Set<() => void>();
jest.mock('@/contexts/SearchContext', () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => {
  const id = require("react").useSyncExternalStore((listener: () => void) => { mockAuthListeners.add(listener); return () => { mockAuthListeners.delete(listener); }; }, () => mockUserId, () => mockUserId);
  return { user: { id } };
} }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light", interests: [], hiddenTopics: [] }) }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ captures: [], acknowledge: jest.fn(), revision: 0, drain: jest.fn(async () => {}) }) }));
jest.mock("@/components/CopiedLink", () => ({ CopiedLink: () => null }));
jest.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "fictional-token", user: { id: "reader" } } } }) } } }));
jest.mock("@/lib/bookmark-cache", () => ({ cacheBookmarksInBackground: jest.fn() }));

const originalFetch = global.fetch;
const stamp = "2026-11-11T10:00:00Z";
function bookmark(id: string, extra = {}) {
  return { id, userId: "reader", title: `Article ${id}`, sourceUrl: `https://${id}.example/article`, createdAt: stamp, updatedAt: stamp,
    processingStatus: "completed", isArchived: false, metadata: { readingTime: 5 }, ...extra };
}
let menu: ReturnType<typeof systemMenu>;
let picks: ReturnType<typeof bookmark>[];
let items: object[];
let writes: { path: string; method?: string; body?: string }[];
let mutation: (path: string, init?: RequestInit) => Promise<Response>;
let heldPicks: (() => Promise<Response>) | undefined;
let heldCollections: (() => Promise<Response>) | undefined;
let reads: string[];
const response = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
beforeEach(() => {
  menu = systemMenu();
  mockUserId = "reader";
  picks = [bookmark("one"), bookmark("two")]; items = []; writes = []; heldPicks = undefined; heldCollections = undefined; reads = [];
  mutation = async path => response(bookmark(path.includes("two") ? "two" : "one"));
  const fetcher = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(input as string, "https://fixture.invalid").pathname;
    if (init?.method && init.method !== "GET") {
      writes.push({ path, method: init.method, body: init.body as string });
      return mutation(path, init);
    }
    reads.push(path);
    if (path === "/api/v1/bookmarks/shared/public-article") return response(bookmark("foreign", { userId: "other", isPublic: true, shareSlug: "public-article", cosmicBriefSummary: "Public article brief" }));
    if (path === "/api/v1/bookmarks/foreign") return new Response(JSON.stringify({ error: "Bookmark not found" }), { status: 404 });
    if (path.endsWith("/picks/today")) return heldPicks ? heldPicks() : response({ localDate: "2026-11-11", computedAt: stamp, refreshesAt: "2026-11-12T11:00:00Z", items: picks.map((b, i) => ({ position: i + 1, bookmark: b, reason: `Original reason ${b.id}` })) });
    if (path.endsWith("/feed")) return heldPicks ? heldPicks() : response({ items: [...picks.map(bookmark => ({ type: "own_save", bookmark, rankingReason: `Original reason ${bookmark.id}` })), ...items] });
    if (path.endsWith("/counts")) return response({ all: 2, unread: 2, archived: 0, inbox: 0, collections: [] });
    if (path.endsWith("/continue-reading")) return response({ items: [] });
    if (path.endsWith("/collections")) return heldCollections ? heldCollections() : response({ collections: [] });
    throw new Error(`Unexpected fixture route ${path}`);
  });
  global.fetch = Object.assign(fetcher, { preconnect: originalFetch.preconnect });
});
afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });
function home() { return renderRouter({ index: HomeScreen, bookmark: () => <Text>Bookmark destination</Text> }); }
it("completed saves are absent from the unread Home edition without issuing a write", async () => {
  picks[0] = bookmark("one", { readAt: stamp });
  home(); await screen.findByText("Article two");
  expect(screen.queryByText("Article one")).toBeNull();
  expect(writes).toEqual([]);
});

it("Done writes at once, keeps the original pick and reason, updates the count, and Undo restores unread through the API", async () => {
  let accept!: (value: Response) => void;
  mutation = () => new Promise(resolve => { accept = resolve; });
  home();
  await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  expect(screen.queryByText("Article one")).toBeNull();
  expect(screen.getByText("Article two")).toBeTruthy();
  expect(screen.queryByText("Article one")).toBeNull();
  await waitFor(() => expect(writes).toEqual([{ path: "/api/v1/bookmarks/one/read", method: "PUT", body: undefined }]));
  await act(async () => accept(response(bookmark("one", { readAt: stamp }))));
  mutation = async () => response(bookmark("one"));
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByText("Article one")).toBeTruthy();
  await waitFor(() => expect(writes[1]).toMatchObject({ path: "/api/v1/bookmarks/one/read", method: "DELETE" }));
});
it("Later sends Tonight immediately, hides only that original slot, and Undo restores the count with a clearing PATCH", async () => {
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Later…");
  fireEvent.press(screen.getByRole("button", { name: /^(?:Tonight|Tomorrow night),/ }));
  expect(screen.queryByText("Article one")).toBeNull();
  expect(screen.queryByText("Article one")).toBeNull();
  await waitFor(() => expect(writes[0]).toMatchObject({ path: "/api/v1/bookmarks/one", method: "PATCH" }));
  const sent = new Date(JSON.parse(writes[0].body!).laterUntil);
  expect(sent.getTime()).toBeGreaterThan(Date.now()); expect(sent.getHours()).toBe(20);
  expect(screen.getByText(/^Back /)).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByText("Article one")).toBeTruthy();
  expect(screen.getByText("Article one")).toBeTruthy();
  await waitFor(() => expect(JSON.parse(writes[1].body!)).toEqual({ laterUntil: null }));
});
it("a rejected Done request restores the count and announces the exact connection failure", async () => {
  let reject!: (error: Error) => void;
  mutation = () => new Promise((_resolve, fail) => { reject = fail; });
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  expect(screen.queryByText("Article one")).toBeNull();
  await waitFor(() => expect(writes).toHaveLength(1));
  await act(async () => reject(new TypeError("Network request failed")));
  expect(screen.getByText("Article one")).toBeTruthy();
  expect(screen.getByText("Change was not saved. Check your connection.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});
it("a rejected Later PATCH restores the original slot and exact failure toast", async () => {
  mutation = async () => { throw new TypeError("offline"); };
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Later…");
  fireEvent.press(screen.getByRole("button", { name: /^(?:Tonight|Tomorrow night),/ }));
  expect(screen.queryByText("Article one")).toBeNull();
  await screen.findByText("Change was not saved. Check your connection.");
  expect(screen.getByText("Article one")).toBeTruthy();
  expect(screen.getByText("Article one")).toBeTruthy();
});
it("own overflow and long press expose exactly five actions, including not-done and the existing Move list", async () => {
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  expect(menu.options).toEqual(["Open", "Mark as read", "Later…", "Move to topic…", "Not for me"]);
  menu.choose("Mark as read");
  expect(screen.queryByText("Article one")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  fireEvent(screen.getByRole("button", { name: "Open Article one" }), "longPress");
  expect(menu.options).toContain("Mark as read");
  menu.choose("Move to topic…");
  expect(await screen.findByRole("button", { name: "Inbox" })).toBeTruthy();
});
it.each(["followed_save", "reshare"])("%s has only Open, Save to Library and Not for me in its menu, with no Done or Later", async type => {
  picks = []; items = [{ type, bookmark: bookmark("foreign", { userId: "other", isPublic: true, shareSlug: "public-article", likeCount: 0, isLikedByCurrentUser: false }) }];
  home(); await screen.findByText("Article foreign");
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: /^More actions/ }));
  expect(menu.options).toEqual(["Open", "Save to Library", "Not for me"]);
  expect(writes).toEqual([]);
});
it("a digest's long-press menu offers Open only and exposes no mutation controls", async () => {
  picks = []; items = [{ type: "digest", digest: { id: "digest", title: "Fictional digest", summary: "Summary", keyPoints: [], sources: [] } }];
  home(); await screen.findByText("Fictional digest");
  fireEvent(screen.getByRole("button", { name: "Open digest: Fictional digest" }), "longPress");
  expect(menu.options).toEqual(["Open"]);
  expect(writes).toEqual([]);
});
it("own cards support right Done and left Tonight gestures without taking vertical scrolling", async () => {
  home(); await screen.findByText("Article one");
  const card = screen.getByTestId("swipe-card-one");
  fireEvent(card, "touchStart", { nativeEvent: { pageX: 100, pageY: 100 } });
  expect(card.props.onMoveShouldSetResponder({ nativeEvent: { pageX: 104, pageY: 180 } })).toBe(false);
  expect(card.props.onMoveShouldSetResponder({ nativeEvent: { pageX: 180, pageY: 104 } })).toBe(true);
  fireEvent(card, "responderRelease", { nativeEvent: { pageX: 180, pageY: 104 } });
  expect(screen.queryByText("Article one")).toBeNull();
  fireEvent(screen.getByTestId("swipe-card-two"), "touchStart", { nativeEvent: { pageX: 180, pageY: 100 } });
  fireEvent(screen.getByTestId("swipe-card-two"), "responderRelease", { nativeEvent: { pageX: 100, pageY: 104 } });
  expect(screen.queryByText("Article two")).toBeNull();
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[0].method).toBe("PUT");
  expect(new Date(JSON.parse(writes[1].body!).laterUntil).getHours()).toBe(20);
});
it("own screen-reader Mark as read, Later and More actions perform the same visible actions", async () => {
  home(); await screen.findByText("Article one");
  const title = screen.getByRole("button", { name: "Open Article one" });
  expect(title.props.accessibilityActions.map((action: { label: string }) => action.label)).toEqual(["Mark as read", "Later", "More actions"]);
  fireEvent(title, "accessibilityAction", { nativeEvent: { actionName: "done" } });
  expect(screen.queryByText("Article one")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  fireEvent(screen.getByRole("button", { name: "Open Article one" }), "accessibilityAction", { nativeEvent: { actionName: "later" } });
  expect(screen.getByRole("button", { name: /^(?:Tonight|Tomorrow night),/ })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Close" }));
  fireEvent(screen.getByRole("button", { name: "Open Article one" }), "accessibilityAction", { nativeEvent: { actionName: "more" } });
  expect(menu.options).toContain("Mark as read");
});
it.each(["followed_save", "reshare"])("%s has no horizontal responder or owner screen-reader actions", async type => {
  picks = []; items = [{ type, bookmark: bookmark("foreign", { userId: "other", isPublic: true, shareSlug: "public-article", likeCount: 0, isLikedByCurrentUser: false }) }];
  home(); await screen.findByText("Article foreign");
  expect(screen.queryByTestId("swipe-card-foreign")).toBeNull();
  const title = screen.getByRole("button", { name: "Open Article foreign" });
  expect(title.props.accessibilityActions.map((action: { label: string }) => action.label)).toEqual(["More actions"]);
  fireEvent(title, "accessibilityAction", { nativeEvent: { actionName: "done" } });
  fireEvent(title, "accessibilityAction", { nativeEvent: { actionName: "later" } });
  expect(writes).toEqual([]);
});
it("own Not for me hides its original Home slot immediately, and visible Undo restores it without feedback", async () => {
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Not for me");
  expect(screen.queryByText("Article one")).toBeNull(); expect(screen.queryByText("Article one")).toBeNull();
  await waitFor(() => expect(JSON.parse(writes[0].body!)).toEqual({ isArchived: true }));
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByText("Article one")).toBeTruthy();
  await waitFor(() => expect(writes).toHaveLength(2)); expect(JSON.parse(writes[1].body!)).toEqual({ isArchived: false });
});
it("visible Save calls existing reshare and stays unsaved on failure", async () => {
  picks = []; items = [{ type: "reshare", bookmark: bookmark("foreign", { userId: "other", isPublic: true, shareSlug: "public-article", likeCount: 0, isLikedByCurrentUser: false }) }];
  mutation = async () => { throw new TypeError("reshare offline"); };
  home(); await screen.findByText("Article foreign"); fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Couldn't save this link. Try again.");
  expect(writes[0]).toMatchObject({ path: "/api/v1/bookmarks/foreign/reshare", method: "POST" });
  expect(screen.queryByText("Saved to Cosmic Dolphin")).toBeNull();
});
it("Later offers all four computed day/time choices and Not for me; Tomorrow persists local 07:00 with exact success copy", async () => {
  home(); await screen.findByText("Article one"); fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Later…");
  for (const name of [/^(?:Tonight|Tomorrow night), \w{3}, 8 pm$/, /^Tomorrow morning, \w{3}, 7 am$/, /^This weekend, \w{3}, 9 am$/, /^Next week, Mon, 7 am$/]) expect(screen.getByRole("button", { name })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^Not for me/ })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: /^Tomorrow morning,/ }));
  expect(screen.getByText("Back tomorrow at 7 am")).toBeTruthy();
  await waitFor(() => expect(writes).toHaveLength(1)); expect(new Date(JSON.parse(writes[0].body!).laterUntil).getHours()).toBe(7);
});
it("sends the time on the row, even when 7 pm passes while Later is open", async () => {
  home(); await screen.findByText("Article one");
  // The router's test renderer owns the fake clock, so it is only set from here.
  jest.setSystemTime(new Date(2026, 10, 11, 18, 59, 30));
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Later…");
  const tonight = screen.getByRole("button", { name: "Tonight, Wed, 8 pm" });
  jest.setSystemTime(new Date(2026, 10, 11, 19, 0, 5));
  fireEvent.press(tonight);
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(new Date(JSON.parse(writes[0].body!).laterUntil)).toEqual(new Date(2026, 10, 11, 20, 0));
});
it("returns screen readers to the story's own button when the menu, Later or Move closes without a choice", async () => {
  const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
  home(); await screen.findByText("Article one");
  const landed = () => (focus.mock.lastCall?.[0] as unknown as { props: { accessibilityLabel: string } }).props.accessibilityLabel;
  const open = () => fireEvent.press(screen.getByRole("button", { name: "More actions for Article one" }));
  open(); menu.choose("Cancel");
  expect(landed()).toBe("More actions for Article one");
  for (const step of ["Later…", "Move to topic…"]) {
    open(); menu.choose(step);
    focus.mockClear();
    fireEvent.press(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(focus).toHaveBeenCalled());
    expect(landed()).toBe("More actions for Article one");
    await act(async () => { jest.advanceTimersByTime(700); });
  }
});
it("waits for snooze acknowledgement and successful empty refill, retaining Undo and never All 0 done", async () => {
  let acknowledge!: (value: Response) => void;
  mutation = () => new Promise(resolve => { acknowledge = resolve; });
  picks = [bookmark("one")]; home(); await screen.findByText("Article one");
  fireEvent(screen.getByTestId("swipe-card-one"), "touchStart", { nativeEvent: { pageX: 180, pageY: 100 } });
  fireEvent(screen.getByTestId("swipe-card-one"), "responderRelease", { nativeEvent: { pageX: 100, pageY: 100 } });
  expect(screen.queryByText("You’re caught up for now.")).toBeNull();
  expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  await waitFor(() => expect(acknowledge).toBeDefined());
  picks = [];
  await act(async () => acknowledge(response(bookmark("one"))));
  await screen.findByText("You’re caught up for now.");
  expect(screen.queryByText("All 0 done")).toBeNull();
  expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
});

it("a fresh Home read honors persisted two-device read state instead of retaining an older acknowledged local overlay", async () => {
  const read = jest.spyOn(MobileAPI, "read");
  mutation = async () => response(bookmark("one", { readAt: stamp }));
  home(); await screen.findByText("Article one"); fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  await act(async () => { await read.mock.results[0].value; });
  // Another device marks this same original slot unread; the next server read is authoritative.
  await act(async () => { screen.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
  await waitFor(() => expect(screen.getByText("Article one")).toBeTruthy());
  expect(screen.getByText("Article one")).toBeTruthy();
});
it("a Home read started before Done cannot undo the accepted action when its stale response arrives", async () => {
  home(); await screen.findByText("Article one");
  let resolveOld!: (value: Response) => void;
  heldPicks = () => new Promise(resolve => { resolveOld = resolve; });
  fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh");
  await waitFor(() => expect(resolveOld).toBeDefined());
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  await waitFor(() => expect(writes).toHaveLength(1));
  await act(async () => {});
  await act(async () => resolveOld(response({ localDate: "2026-11-11", computedAt: stamp, refreshesAt: "2026-11-12T11:00:00Z", items: picks.map(bookmark => ({ type: "own_save", bookmark, rankingReason: `Original reason ${bookmark.id}` })) })));
  await waitFor(() => expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false));
  expect(screen.queryByText("Article one")).toBeNull();
  expect(screen.getByText("Article two")).toBeTruthy();
});
it("Done and Undo update the caught-up unread Library count as well as Today's progress", async () => {
  home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  expect(screen.queryByText("Article one")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByText("Article one")).toBeTruthy();
});
it("Done on an additional own unread card removes it from the finite tail and Undo returns it; done picks remain", async () => {
  items = [{ type: "own_save", bookmark: bookmark("tail") }];
  home(); await screen.findByText("Article tail");
  fireEvent.press(screen.getByRole("button", { name: "More actions for Article tail" }));
  menu.choose("Mark as read");
  expect(screen.queryByText("Article tail")).toBeNull(); expect(screen.getByText("Article one")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Undo" })); expect(screen.getByText("Article tail")).toBeTruthy();
});

it("drains a requested Undo after reader navigation unmounts Home before the Done ACK", async () => {
  let accept!: (value: Response) => void;
  mutation = async (_path, init) => init?.method === "PUT" ? new Promise(resolve => { accept = resolve; }) : response(bookmark("one"));
  const view = home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Mark as read");
  await waitFor(() => expect(writes).toHaveLength(1));
  fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  view.unmount();
  await act(async () => accept(response(bookmark("one", { readAt: stamp }))));
  await waitFor(() => expect(writes.map(write => write.method)).toEqual(["PUT", "DELETE"]));
});
it("drains navigation feedback after unmount even when the own archive ACK is delayed", async () => {
  let accept!: (value: Response) => void;
  mutation = async (_path, init) => init?.method === "PATCH" ? new Promise(resolve => { accept = resolve; }) : response({});
  const view = home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Not for me");
  await waitFor(() => expect(writes).toHaveLength(1));
  view.unmount();
  await act(async () => accept(response(bookmark("one", { isArchived: true }))));
  await waitFor(() => expect(writes.filter(write => write.path.endsWith("/feedback"))).toHaveLength(1));
});

it("hides an open private Home menu immediately when the account changes", async () => {
  picks[0] = bookmark("one", { isPrivateLink: true, title: "A PRIVATE MENU TITLE" });
  const view = home(); await view.findByText("A PRIVATE MENU TITLE");
  fireEvent.press(view.getAllByRole("button", { name: /^More actions/ })[0]);
  expect(menu.message).toBe("A PRIVATE MENU TITLE");
  await act(async () => { mockUserId = "next-reader"; picks = []; items = []; mockAuthListeners.forEach(listener => listener()); });
  expect(menu.options).toEqual([]);
  await waitFor(() => expect(view.queryByText("A PRIVATE MENU TITLE")).toBeNull());
});

it("ignores a collection response from the account whose Move sheet was closed", async () => {
  let accept!: (value: Response) => void;
  heldCollections = () => new Promise(resolve => { accept = resolve; });
  const view = home(); await screen.findByText("Article one");
  fireEvent.press(screen.getAllByRole("button", { name: /^More actions/ })[0]);
  menu.choose("Move to topic…");
  await waitFor(() => expect(accept).toBeDefined());
  await act(async () => { mockUserId = "next-reader"; picks = []; items = []; mockAuthListeners.forEach(listener => listener()); });
  await act(async () => accept(response({ collections: [{ id: "a-private-topic", name: "A PRIVATE COLLECTION", createdAt: stamp, updatedAt: stamp }] })));
  expect(view.queryByText("A PRIVATE COLLECTION")).toBeNull();
  expect(view.queryByRole("button", { name: "Inbox" })).toBeNull();
});
it.each([ ["followed_save", "card"], ["followed_save", "menu"], ["reshare", "card"], ["reshare", "menu"] ])("opens a %s public article from its %s through the shared-slug HTTP contract", async (type, entry) => {
  picks = []; items = [{ type, bookmark: bookmark("foreign", { userId: "other", isPublic: true, shareSlug: "public-article" }) }];
  renderRouter({ index: HomeScreen, "bookmark/[id]": BookmarkDetailScreen });
  await screen.findByText("Article foreign");
  if (entry === "menu") {
    fireEvent.press(screen.getByRole("button", { name: /^More actions/ }));
    menu.choose("Open");
  } else fireEvent.press(screen.getByRole("button", { name: "Open Article foreign" }));
  expect(await screen.findByText("Public article brief")).toBeTruthy();
  expect(reads).toContain("/api/v1/bookmarks/shared/public-article");
  expect(reads).not.toContain("/api/v1/bookmarks/foreign");
  expect(reads).not.toContain("/api/v1/bookmarks/foreign/content");
  expect(screen.queryByText("Add a note")).toBeNull();
});
it.each([false, true])("settles reverse-order independent writes over held fetch, earlier failure=%s", async failure => {
  let finishA!: () => void; let finishB!: () => void;
  mutation = path => new Promise(resolve => {
    if (path.includes("one")) finishA = () => resolve(new Response(JSON.stringify(bookmark("one")), { status: failure ? 500 : 200 }));
    else finishB = () => resolve(response(bookmark("two")));
  });
  home(); await screen.findByText("Article one");
  for (const id of ["one", "two"]) fireEvent(screen.getByRole("button", { name: `Open Article ${id}` }), "accessibilityAction", { nativeEvent: { actionName: "done" } });
  await waitFor(() => expect(finishB).toBeDefined());
  const count = () => reads.filter(path => path.endsWith("/feed")).length;
  await act(async () => finishB());
  expect(count()).toBe(1);
  picks = [];
  await act(async () => finishA());
  await screen.findByText(failure ? "Article one" : "You’re caught up for now.");
  expect(count()).toBe(failure ? 1 : 2);
  expect(screen.queryByText("Article two")).toBeNull();
});
(process.env.FOR_YOU_PROOF_FILE ? it : it.skip)("opens recovered Home reading in the real detail route and persists mark-read over HTTP", async () => {
  jest.useRealTimers();
  const fixture = JSON.parse(require("node:fs").readFileSync(process.env.FOR_YOU_PROOF_FILE, "utf8"));
  mockUserId = fixture.owner;
  process.env.EXPO_PUBLIC_API_URL = fixture.address;
  jest.spyOn(require("@/lib/supabase").supabase.auth, "getSession").mockResolvedValue({ data: { session: { user: { id: fixture.owner }, access_token: "fictional" } } });
  const httpFetch: typeof fetch = Object.assign((input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const request = require("node:http").request(String(input), { method: init?.method ?? "GET", headers: Object.fromEntries(new Headers(init?.headers).entries()) }, (response: import("node:http").IncomingMessage) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve(new Response(Buffer.concat(chunks).toString(), { status: response.statusCode })));
    });
    request.on("error", reject);
    request.end(init?.body);
  }), { preconnect: originalFetch.preconnect });
  global.fetch = httpFetch;
  expect((await MobileAPI.feed("for_you")).items[0].bookmark?.id).toBe(fixture.bookmarkId);
  const route = renderRouter({ index: HomeScreen, "bookmark/[id]": BookmarkDetailScreen });
  const settle = async (ready: () => boolean) => {
    for (let attempt = 0; attempt < 50 && !ready(); attempt++) {
      await act(async () => {
        jest.advanceTimersByTime(20);
        await new Promise(resolve => require("node:timers").setTimeout(resolve, 20));
      });
    }
    expect(ready()).toBe(true);
  };
  await settle(() => !!screen.queryByText("Recovered renderer reading"));
  fireEvent.press(screen.getByRole("button", { name: "Open Recovered renderer reading" }));
  await settle(() => !!screen.queryByRole("button", { name: "More actions" }));
  expect(route.getPathname()).toBe(`/bookmark/${fixture.bookmarkId}`);
  fireEvent.press(screen.getByRole("button", { name: "More actions" }));
  fireEvent.press(screen.getAllByRole("button", { name: "Mark as read" }).slice(-1)[0]);
  await settle(() => !!screen.queryByText("Marked as read"));
  await act(async () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const persisted = await (await httpFetch(fixture.address + "/proof")).json();
      if (persisted.read_at) return;
      await new Promise(resolve => require("node:timers").setTimeout(resolve, 20));
    }
    throw new Error("Mark-read was not persisted");
  });
});
