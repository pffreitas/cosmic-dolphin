import AsyncStorage from "@react-native-async-storage/async-storage";
import { BookmarkFromJSON, FeedItemFromJSON, HomeSectionFromJSON } from "@cosmic-dolphin/api-client";
import { BookmarkActions } from "../bookmark-actions";
import { homeRemovals } from "../home-removals";
import { readHomeFeedCache, writeHomeFeedCache } from "../home-feed-cache";
import { nextReadingSequence } from "../reading-sequence";

jest.mock("../supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "fictional-token", user: { id: "reader" } } } }) } } }));
jest.mock("../bookmark-cache", () => ({ cacheBookmarksInBackground: jest.fn() }));
const json = (id: string, extra = {}) => ({ id, userId: "reader", title: id, sourceUrl: `https://${id}.example`, createdAt: "2026-11-11T10:00:00Z", updatedAt: "2026-11-11T10:00:00Z", isArchived: false, processingStatus: "completed", ...extra });
const bookmark = (id = "one", extra = {}) => BookmarkFromJSON(json(id, extra));
const own = (id = "one", extra = {}) => ({ type: "own_save" as const, bookmark: bookmark(id, extra) });
const originalFetch = global.fetch;
let answer: (path: string, init?: RequestInit) => Promise<Response>;
const ok = async () => new Response(JSON.stringify(json("one")), { status: 200 });
const refused = async () => new Response("{}", { status: 500 });
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const reach = (id = "one", owner = "reader") => homeRemovals.of(owner).get(id)?.reach;
beforeEach(async () => {
  jest.useFakeTimers(); homeRemovals.clear(); await AsyncStorage.clear(); answer = ok;
  global.fetch = Object.assign(jest.fn((input: string | URL | Request, init?: RequestInit) => answer(String(input), init)), { preconnect: originalFetch.preconnect });
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); global.fetch = originalFetch; });

describe("writes from any screen", () => {
  it.each([
    ["Done", "story", (screen: BookmarkActions) => screen.done(bookmark(), true)],
    ["Later", "story", (screen: BookmarkActions) => screen.later(bookmark())],
    ["Not for me", "everywhere", (screen: BookmarkActions) => screen.reject(own())],
  ] as const)("%s records the save when the write succeeds, not before", async (_name, expected, act) => {
    let accept!: () => void;
    answer = () => new Promise(resolve => { accept = () => void ok().then(resolve); });
    act(new BookmarkActions("reader")); await settle();
    expect(reach()).toBeUndefined();
    accept(); await settle();
    expect(reach()).toBe(expected);
  });
  it("records nothing when the write fails", async () => {
    answer = refused;
    new BookmarkActions("reader").done(bookmark(), true); await settle();
    expect(reach()).toBeUndefined();
  });
  it("a followed story is recorded when its feedback is accepted", async () => {
    const screen = new BookmarkActions("reader");
    screen.reject({ type: "followed_save", bookmark: bookmark("one", { userId: "someone" }) }); await settle();
    expect(reach()).toBeUndefined();
    screen.closeToast(); await settle();
    expect(reach()).toBe("everywhere");
  });
  it("Undo clears the entry at once, and a refused Undo puts it back", async () => {
    const screen = new BookmarkActions("reader");
    screen.done(bookmark(), true); await settle();
    screen.getSnapshot().toast!.undo!();
    expect(reach()).toBeUndefined();
    await settle();
    expect(reach()).toBeUndefined();
    screen.done(bookmark(), true); await settle();
    answer = refused;
    screen.getSnapshot().toast!.undo!(); await settle();
    expect(reach()).toBe("story");
  });
  it("Undo of Not for me clears the entry", async () => {
    const screen = new BookmarkActions("reader");
    screen.reject(own()); await settle();
    screen.getSnapshot().toast!.undo!(); await settle();
    expect(reach()).toBeUndefined();
  });
  it("a write that finishes after its screen closed is still recorded, and a refused one is not", async () => {
    const accepted = new BookmarkActions("reader");
    accepted.done(bookmark(), true); accepted.dispose(); await settle();
    expect(reach()).toBe("story");
    answer = refused;
    const failed = new BookmarkActions("reader");
    failed.done(bookmark("two"), true); failed.dispose(); await settle();
    expect(reach("two")).toBeUndefined();
  });
  it("Done on an archived save keeps its cards out of Home", async () => {
    new BookmarkActions("reader").done(bookmark("one", { isArchived: true }), true); await settle();
    expect(reach()).toBe("everywhere");
  });
});

describe("the record", () => {
  it("belongs to one owner and is emptied for the next", () => {
    homeRemovals.record("reader", "one", "everywhere");
    expect(reach("one", "other")).toBeUndefined();
    homeRemovals.clear("reader");
    expect(reach()).toBe("everywhere");
    homeRemovals.clear("other");
    expect(reach()).toBeUndefined();
  });
  it("a rebuild clears what was written before its read, except rows it kept", () => {
    homeRemovals.record("reader", "before", "everywhere");
    homeRemovals.record("reader", "kept", "story");
    const read = nextReadingSequence();
    homeRemovals.record("reader", "during", "story");
    homeRemovals.rebuilt("reader", read, new Set(["kept"]));
    expect([...homeRemovals.of("reader").keys()]).toEqual(["kept", "during"]);
  });
  it("follows the state Library's reply carries", () => {
    homeRemovals.follow(bookmark("one", { isArchived: true }));
    expect(reach()).toBe("everywhere");
    homeRemovals.follow(bookmark("one", { readAt: "2026-11-11T10:00:00Z" }));
    expect(reach()).toBe("story");
    homeRemovals.follow(bookmark("one"));
    expect(reach()).toBeUndefined();
  });
  it.each([
    ["everywhere", ["two"], ["two"]],
    ["story", ["two"], ["one", "two"]],
  ] as const)("reach %s takes the row out of the saved Home", async (value, items, cards) => {
    await writeHomeFeedCache({ userId: "reader", resume: [],
      items: ["one", "two"].map(id => FeedItemFromJSON({ type: "own_save", bookmark: json(id) })),
      sections: [HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: ["one", "two"].map(id => ({ type: "own_save", bookmark: json(id) })) })] });
    homeRemovals.record("reader", "one", value); await settle();
    const saved = await readHomeFeedCache("reader");
    expect(saved?.items.map(item => item.bookmark!.id)).toEqual(items);
    expect(saved?.sections[0].items.map(item => item.bookmark!.id)).toEqual(cards);
  });
});
