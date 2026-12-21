import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedItemFromJSON, HomeSectionFromJSON, type FeedItem, type FeedResponse, type HomeSection } from "@cosmic-dolphin/api-client";

import { ToastProvider } from "@/components/ui/toast";
import { BookmarksClientAPI } from "@/lib/api/bookmarks-client";
import { FeedClientAPI } from "@/lib/api/feed-client";
import { makeStore, type AppStore } from "@/lib/store";
import { captureStarted, saveCapture } from "@/lib/store/slices/bookmarksSlice";
import { accountObserved, editionBuilt, nextHomeSequence, removalCleared, removalRecorded } from "@/lib/store/slices/homeSlice";
import { toHomeEntries, toHomeSections } from "../home-data";
import { HomeFallback, HomeView, type HomeViewProps } from "../home-view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/my/dashboard" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));
vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const NOW = new Date("2026-12-20T12:00:00Z");
const raw = (id: string, more: { type?: string; tags?: string[]; status?: string } = {}) => ({
  type: more.type ?? "own_save",
  bookmark: {
    id, title: `Title ${id}`, sourceUrl: `https://${id}.example/post`, userId: "a", cosmicTags: more.tags ?? [],
    createdAt: "2026-12-19T12:00:00Z", updatedAt: "2026-12-19T12:00:00Z", isLikedByCurrentUser: false,
    processingStatus: more.status ?? "completed", cosmicBriefSummary: `First of ${id}. Second of ${id}.`,
  },
});
const items = (...ids: string[]) => ids.map((id) => FeedItemFromJSON(raw(id)) as FeedItem);
const entries = (...ids: string[]) => toHomeEntries(items(...ids), NOW);
const recent = (...ids: string[]) => HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: ids.map((id) => raw(id)) });
const topic = (key: string, ...ids: string[]) =>
  HomeSectionFromJSON({ kind: "topic", title: key.toUpperCase(), topic: key, matchingCount: 9, items: ids.map((id) => raw(id, { tags: [key] })) });
const sections = (...list: HomeSection[]) => toHomeSections(list, NOW);

let store: AppStore;
let mounted: { root: Root; container: HTMLElement } | undefined;
let seenBySentinel: (() => void) | undefined;
const page = vi.spyOn(FeedClientAPI, "page");
const shelves = vi.spyOn(FeedClientAPI, "sections");
const send = vi.spyOn(FeedClientAPI, "send");
const timeline = vi.spyOn(BookmarksClientAPI, "getProcessingTimeline");

/** Each block is 400px tall, so jsdom can answer where a block is on screen. */
let scrollY = 0;
const scrollBy = vi.fn(({ top }: { top: number }) => { scrollY += top; });

beforeEach(() => {
  store = makeStore();
  scrollY = 0;
  for (const mock of [page, shelves, send, timeline]) mock.mockReset();
  shelves.mockResolvedValue([]);
  send.mockResolvedValue({ success: true } as never);
  timeline.mockReturnValue(new Promise(() => undefined));
  router.push.mockClear();
  router.refresh.mockClear();
  scrollBy.mockClear();
  vi.stubGlobal("scrollBy", scrollBy);
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private notify: (records: { isIntersecting: boolean }[]) => void) {}
    observe() { seenBySentinel = () => this.notify([{ isIntersecting: true }]); }
    disconnect() { seenBySentinel = undefined; }
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const block = this.closest("[data-home-block]");
    const index = block ? [...document.querySelectorAll("[data-home-block]")].indexOf(block) : 0;
    const top = index * 400 - scrollY;
    return { top, bottom: top + 400, height: 400, left: 0, right: 0, width: 0, x: 0, y: top } as DOMRect;
  });
});

afterEach(() => {
  leave();
  vi.unstubAllGlobals();
});

function open(props: Partial<HomeViewProps> = {}, element?: React.ReactElement) {
  leave();
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  mounted = { root, container };
  render(props, element);
}
function render(props: Partial<HomeViewProps>, element?: React.ReactElement) {
  act(() => mounted!.root.render(
    <Provider store={store}>
      <ToastProvider>
        {element ?? <HomeView viewerId="a" entries={[]} newUser={false} rail={{ continueReading: [], topics: [], people: [] }} {...props} />}
      </ToastProvider>
    </Provider>
  ));
}
function leave() {
  if (!mounted) return;
  act(() => mounted!.root.unmount());
  mounted.container.remove();
  mounted = undefined;
}
const blocks = () => [...document.querySelectorAll<HTMLElement>("[data-home-block]")].map((node) => node.dataset.homeBlock!.replace("bookmark:", ""));
const cardsOf = (title: string) => within(screen.getByRole("region", { name: title })).getAllByRole("link").map((link) => link.getAttribute("href")!.replace("/bookmarks/", ""));
const removed = (id: string, reach: "everywhere" | "story") =>
  act(() => void store.dispatch(removalRecorded({ ownerEpoch: store.getState().home.ownerEpoch, ids: [id], reach, sequence: nextHomeSequence() })));
const link = (id: string) => document.querySelector<HTMLAnchorElement>(`a[href="/bookmarks/${id}"]`)!;
const openLink = (id: string) => {
  link(id).addEventListener("click", (event) => event.preventDefault(), { once: true });
  act(() => void fireEvent.click(link(id)));
};
async function choose(id: string, name: RegExp | string) {
  act(() => void fireEvent.keyDown(screen.getByRole("button", { name: `More actions for Title ${id}` }), { key: "Enter" }));
  const item = await screen.findByRole("menuitem", { name });
  await act(async () => void fireEvent.click(item));
}
const reply = (next: Partial<FeedResponse>) => ({ items: [], computedAt: NOW, ...next }) as FeedResponse;

describe("one Stream", () => {
  it("has no greeting, date, scope copy or tabs, and opens with Your last saves", () => {
    open({ entries: entries("s1", "s2"), sections: sections(recent("r1"), topic("ai", "t1", "t2")) });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Home");
    expect(document.body.textContent).not.toMatch(/Good (morning|afternoon|evening)|Hello|Ranked for|Updated|For you|Following|Unread/);
    expect(blocks()).toEqual(["recent_saves", "s1", "topic:ai", "s2"]);
    expect(screen.getByText("That's everything for now.")).toBeTruthy();
    expect(screen.queryByText("Back to top")).toBeNull();
  });

  it("shows five saves and no topics from an API that ignores include=topics", () => {
    const fifteen = Array.from({ length: 15 }, (_, index) => `r${index}`);
    open({ entries: entries("s1", "r9"), sections: sections(recent(...fifteen)) });
    expect(cardsOf("Your last saves")).toEqual(fifteen.slice(0, 5));
    expect(blocks()).toEqual(["recent_saves", "s1", "r9"]);
    expect(document.body.textContent).toContain("First of s1.");
  });

  it("puts a save still in the pipeline in Saving now, not in the Stream", () => {
    open({ entries: toHomeEntries([FeedItemFromJSON(raw("p", { type: "pending", status: "processing" })) as FeedItem, ...items("s1")], NOW) });
    expect(blocks()).toEqual(["s1"]);
    expect(within(screen.getByRole("region", { name: "Saving now" })).getByRole("link", { name: "Title p" })).toBeTruthy();
  });
});

describe("the held edition", () => {
  it("keeps its rows, pages and shelves on return, whatever the server sends", async () => {
    page.mockResolvedValue(reply({ items: items("s3") }));
    open({ entries: entries("s1", "s2"), sections: sections(recent("r1")), nextCursor: "two" });
    await act(async () => seenBySentinel!());
    expect(blocks()).toEqual(["recent_saves", "s1", "s2", "s3"]);

    leave();
    open({ entries: entries("new"), sections: sections(recent("new")), nextCursor: "other" });
    expect(blocks()).toEqual(["recent_saves", "s1", "s2", "s3"]);
    render({ entries: entries("newer") });
    expect(blocks()).toEqual(["recent_saves", "s1", "s2", "s3"]);
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("stays on screen while the server is still answering", () => {
    open({ entries: entries("s1") });
    leave();
    open({}, <HomeFallback viewerId="a" />);
    expect(blocks()).toEqual(["s1"]);
    expect(screen.getByRole("complementary", { name: "Reading context" }).getAttribute("aria-busy")).toBe("true");
    leave();
    open({}, <HomeFallback viewerId="b" />);
    expect(blocks()).toEqual([]);
  });

  it("is dropped with the account, and never shown to the next one", () => {
    open({ entries: entries("s1") });
    act(() => void store.dispatch(accountObserved("b")));
    expect(blocks()).toEqual([]);
    render({ viewerId: "b", entries: entries("theirs") });
    expect(blocks()).toEqual(["theirs"]);
    act(() => void store.dispatch(accountObserved("a")));
    expect(blocks()).toEqual([]);
    render({ entries: entries("s2") });
    expect(blocks()).toEqual(["s2"]);
  });

  it("reads Home again when the account returns before the server answered for the other one", async () => {
    const first = entries("s1", "s2");
    page.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(reply({ items: items("s2") }));
    open({ entries: first });
    removed("s1", "everywhere");
    act(() => void store.dispatch(accountObserved("b")));
    await act(async () => void store.dispatch(accountObserved("a")));
    expect(blocks()).toEqual([]);
    expect(screen.getByText("The feed couldn't be refreshed.")).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    expect(blocks()).toEqual(["s2"]);
    expect(page).toHaveBeenCalledTimes(2);
  });

  it("asks the server again after a failed first load, and opens on what comes back", () => {
    open({ error: "We couldn't reach your feed." });
    expect(screen.queryByText("You're caught up for now.")).toBeNull();
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    render({ entries: entries("s1") });
    expect(blocks()).toEqual(["s1"]);
    expect(screen.queryByText("We couldn't reach your feed.")).toBeNull();
  });

  it("retries only the page that failed", async () => {
    page.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(reply({ items: items("s2") }));
    open({ entries: entries("s1"), nextCursor: "two" });
    await act(async () => seenBySentinel!());
    expect(blocks()).toEqual(["s1"]);
    expect(screen.getByText("The next page didn't arrive.")).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    expect(page.mock.calls.map(([query]) => query.cursor)).toEqual(["two", "two"]);
    expect(blocks()).toEqual(["s1", "s2"]);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("keeps paging past a page whose rows are all on screen already", async () => {
    page.mockResolvedValueOnce(reply({ items: items("r1"), nextCursor: "three" })).mockResolvedValueOnce(reply({ items: items("s2") }));
    open({ entries: entries("s1"), sections: sections(recent("r1")), nextCursor: "two" });
    await act(async () => seenBySentinel!());
    expect(blocks()).toEqual(["recent_saves", "s1"]);
    await act(async () => seenBySentinel!());
    expect(blocks()).toEqual(["recent_saves", "s1", "s2"]);
  });

  it("keeps a story saved from Home in place with Save pressed after a return", async () => {
    const followed = { ...raw("f1", { type: "followed_save" }), actor: { id: "x", handle: "maya", name: "Maya" } };
    followed.bookmark = { ...followed.bookmark, isPublic: true, shareSlug: "f1" } as never;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ bookmark: raw("mine").bookmark, alreadySaved: false }), { status: 200, headers: { "Content-Type": "application/json" } })));
    vi.spyOn(BookmarksClientAPI, "reshare").mockResolvedValue({} as never);
    open({ entries: toHomeEntries([FeedItemFromJSON(followed) as FeedItem], NOW) });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save" })));
    await waitFor(() => expect(screen.getByRole("button", { name: "Saved" })).toBeTruthy());
    leave();
    open({ entries: [] });
    expect(blocks()).toEqual(["f1"]);
    expect(screen.getByRole("button", { name: "Saved" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("removals and feedback", () => {
  const full = () => ({ entries: entries("s1", "s2", "s3", "s4"), sections: sections(recent("r1", "r2"), topic("ai", "t1", "t2"), topic("ux", "t3", "t4")) });

  it("drops a deleted save everywhere and a read one only as a story, and moves nothing else", () => {
    open(full());
    leave();
    removed("r1", "everywhere");
    removed("t1", "story");
    removed("s1", "story");
    open();
    expect(blocks()).toEqual(["recent_saves", "topic:ai", "s2", "s3", "topic:ux", "s4"]);
    expect(cardsOf("Your last saves")).toEqual(["r2"]);
    expect(cardsOf("AI")).toEqual(["t1", "t2"]);
  });

  it("brings an archived save back when Library restores it", () => {
    open(full());
    leave();
    removed("s1", "everywhere");
    act(() => void store.dispatch(removalCleared({ ownerEpoch: store.getState().home.ownerEpoch, ids: ["s1"], reach: "everywhere" })));
    open();
    expect(blocks()).toContain("s1");
  });

  it("removes a muted topic's shelf and stories, without asking the server for a new page", async () => {
    open({ ...full(), entries: toHomeEntries([raw("s1", { tags: ["ai"] }), raw("s2"), raw("s3")].map((item) => FeedItemFromJSON(item) as FeedItem), NOW) });
    await choose("s1", /^Mute/);
    expect(send).toHaveBeenCalledWith({ kind: "mute_topic", topic: "ai" }, "a");
    expect(blocks()).toEqual(["recent_saves", "s2", "s3", "topic:ux"]);
    expect(router.refresh).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
    leave();
    open();
    expect(blocks()).toEqual(["recent_saves", "s2", "s3", "topic:ux"]);
  });

  it("puts the row back when the feedback does not arrive", async () => {
    send.mockRejectedValue(new Error("offline"));
    open(full());
    await choose("s1", "Not interested");
    await screen.findByText("That didn't reach the ranker");
    expect(blocks()).toEqual(["recent_saves", "s1", "topic:ai", "s2", "s3", "topic:ux", "s4"]);
  });

  it("rebuilds once the last story is gone, and says so when that fails", async () => {
    page.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(reply({ items: items("fresh") }));
    shelves.mockResolvedValue([recent("r9")]);
    open({ entries: entries("s1"), sections: sections(recent("r1")) });
    leave();
    removed("s1", "everywhere");
    open();
    await screen.findByText("The feed couldn't be refreshed.");
    expect(page).toHaveBeenCalledTimes(1);
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    expect(blocks()).toEqual(["recent_saves", "fresh"]);
    expect(cardsOf("Your last saves")).toEqual(["r9"]);
  });

  it("rebuilds without shelves when only the sections fail", async () => {
    page.mockResolvedValue(reply({ items: items("fresh") }));
    shelves.mockRejectedValue(new Error("offline"));
    open({ entries: entries("s1"), sections: sections(recent("r1")) });
    await choose("s1", "Not interested");
    await waitFor(() => expect(blocks()).toEqual(["fresh"]));
  });
});

describe("a capture that finishes", () => {
  const capture = async (id: string) => {
    act(() => {
      store.dispatch(captureStarted({ id: `c-${id}`, ownerId: "a", url: `https://${id}.example/post`, domain: `${id}.example`, title: `Capture ${id}`, status: "saving" }));
      store.dispatch(saveCapture.fulfilled({ captureId: `c-${id}`, ownerId: "a", bookmarkId: id, alreadySaved: false, processingStatus: "processing" }, "request", { url: "" }));
    });
  };
  const finish = (id: string) => ({ bookmark: { id, processingStatus: "completed" }, events: [] }) as never;

  it("says Saved in the strip and leaves the Stream alone", async () => {
    timeline.mockResolvedValue(finish("new"));
    open({ entries: entries("s1") });
    await capture("new");
    await waitFor(() => expect(screen.getByRole("region", { name: "Saving now" }).textContent).toContain("Saved"));
    expect(blocks()).toEqual(["s1"]);
    expect(page).not.toHaveBeenCalled();
  });

  it("joins at once when no story is shown, and leaves the strip", async () => {
    timeline.mockResolvedValue(finish("new"));
    page.mockResolvedValue(reply({ items: items("new") }));
    open({ newUser: true });
    await capture("new");
    await waitFor(() => expect(blocks()).toEqual(["new"]));
    expect(page).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("region", { name: "Saving now" })).toBeNull();
  });
});

describe("the return position", () => {
  const list = () => ({ entries: entries("s1", "s2", "s3", "s4") });

  it("puts the same block at the same offset, with the opened card focused", () => {
    open(list());
    scrollY = 550;
    openLink("s3");
    leave();
    scrollY = 0;
    open();
    expect(scrollY).toBe(550);
    expect(document.activeElement).toBe(link("s3"));
  });

  it("restores a shelf's offset and focuses the opened tile", () => {
    open({ entries: entries("s1"), sections: sections(recent("r1", "r2", "r3")) });
    document.querySelector<HTMLElement>("[data-home-strip]")!.scrollLeft = 320;
    openLink("r2");
    leave();
    open();
    expect(document.querySelector<HTMLElement>("[data-home-strip]")!.scrollLeft).toBe(320);
    expect(document.activeElement).toBe(link("r2"));
    leave();
    removed("r2", "everywhere");
    open();
    expect(document.activeElement).not.toBe(link("r2"));
  });

  it("moves to the next story when the opened one was removed, else the previous", () => {
    open(list());
    scrollY = 550;
    openLink("s3");
    leave();
    removed("s3", "everywhere");
    scrollY = 0;
    open();
    expect(blocks()).toEqual(["s1", "s2", "s4"]);
    expect(scrollY).toBe(550);
    expect(document.activeElement).toBe(link("s4"));

    openLink("s4");
    leave();
    removed("s4", "everywhere");
    open();
    expect(document.activeElement).toBe(link("s2"));
  });

  it("focuses the next story when the one on top was removed in Library", () => {
    open(list());
    scrollY = 550;
    leave();
    open();
    expect(document.activeElement).toBe(document.body);
    leave();
    removed("s2", "everywhere");
    open();
    expect(scrollY).toBe(550);
    expect(document.activeElement).toBe(link("s3"));
  });

  it("gives a row dismissed on Home's place and focus to the next story", async () => {
    open(list());
    scrollY = 350;
    await choose("s2", "Not interested");
    expect(blocks()).toEqual(["s1", "s3", "s4"]);
    expect(scrollY).toBe(350);
    expect(document.activeElement).toBe(link("s3"));
  });

  it("moves on when the opened story goes after Back, until the reader does something else", () => {
    open(list());
    scrollY = 550;
    openLink("s3");
    leave();
    open();
    expect(document.activeElement).toBe(link("s3"));
    removed("s3", "story");
    expect(blocks()).toEqual(["s1", "s2", "s4"]);
    expect(scrollY).toBe(550);
    expect(document.activeElement).toBe(link("s4"));

    openLink("s4");
    leave();
    open();
    act(() => void fireEvent.wheel(window));
    (document.activeElement as HTMLElement).blur();
    removed("s4", "story");
    expect(document.activeElement).toBe(document.body);
  });

  it("keeps the place in a Stream that replaced the first-save screen", () => {
    open({ newUser: true });
    expect(blocks()).toEqual([]);
    render({ newUser: true, entries: entries("s1") });
    act(() => void store.dispatch(editionBuilt({ ownerEpoch: store.getState().home.ownerEpoch, read: nextHomeSequence(), pages: [entries("s1", "s2", "s3")], sections: [] })));
    expect(blocks()).toEqual(["s1", "s2", "s3"]);
    scrollY = 350;
    openLink("s2");
    leave();
    scrollY = 0;
    open();
    expect(scrollY).toBe(350);
    expect(document.activeElement).toBe(link("s2"));
  });

  it("reads the position before browser Back scrolls the other page", () => {
    open(list());
    scrollY = 550;
    const here = window.location.href;
    window.history.pushState(null, "", "/my/library");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
    scrollY = 0;
    leave();
    window.history.pushState(null, "", here);
    open();
    expect(scrollY).toBe(550);
  });
});
