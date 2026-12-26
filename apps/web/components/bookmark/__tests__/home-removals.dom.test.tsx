import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookmarkReadStatus, BookmarkScope, BookmarkSort, FeedItemFromJSON, HomeSectionFromJSON, type Bookmark } from "@cosmic-dolphin/api-client";

import { BookmarkDetail } from "@/components/bookmark/detail/bookmark-detail";
import { toDetailModel } from "@/components/bookmark/detail/detail-data";
import { LibraryView } from "@/components/bookmark/library/library-view";
import { toLibraryItem } from "@/components/bookmark/library/row-data";
import { toHomeEntries, toHomeSections } from "@/components/feed/home-data";
import { HomeView } from "@/components/feed/home-view";
import { LibraryDndProvider } from "@/components/shell/library-dnd";
import { ToastProvider } from "@/components/ui/toast";
import { BookmarksClientAPI } from "@/lib/api/bookmarks-client";
import { ReadingClientAPI } from "@/lib/api/reading-client";
import { makeStore, type AppStore } from "@/lib/store";
import { accountObserved } from "@/lib/store/slices/homeSlice";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/my/library" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const NOW = new Date("2026-12-20T12:00:00Z");
const save = (id: string, more: Partial<Bookmark> = {}) =>
  ({ id, title: `Title ${id}`, sourceUrl: `https://${id}.example/post`, userId: "a", createdAt: NOW, updatedAt: NOW, processingStatus: "completed", isRead: false, isLikedByCurrentUser: false, likeCount: 0, ...more }) as Bookmark;

let store: AppStore;
let root: Root;
let container: HTMLElement;

beforeEach(() => {
  store = makeStore();
  store.dispatch(accountObserved("a"));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("scrollBy", vi.fn());
  vi.spyOn(BookmarksClientAPI, "markRead").mockImplementation(async (id) => save(id, { isRead: true }));
  vi.spyOn(BookmarksClientAPI, "markUnread").mockImplementation(async (id) => save(id));
  vi.spyOn(BookmarksClientAPI, "update").mockImplementation(async (id) => save(id));
  vi.spyOn(BookmarksClientAPI, "remove").mockResolvedValue(undefined as never);
  vi.spyOn(ReadingClientAPI, "listHighlights").mockResolvedValue([]);
  vi.spyOn(ReadingClientAPI, "getProgress").mockResolvedValue(null);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const show = (element: React.ReactElement) =>
  act(() => root.render(<Provider store={store}><ToastProvider><LibraryDndProvider>{element}</LibraryDndProvider></ToastProvider></Provider>));
const library = (saves: Bookmark[], scope: BookmarkScope = BookmarkScope.All) => show(
  <LibraryView key={scope} view={{ scope, sort: BookmarkSort.Newest, readStatus: BookmarkReadStatus.All }} items={saves.map((bookmark) => toLibraryItem(bookmark, NOW))} counts={null} collections={[]} sortExplicit />
);
const detail = (bookmark: Bookmark) => show(<BookmarkDetail model={toDetailModel(bookmark, { mode: "owner", now: NOW })} />);
const reaches = () => Object.fromEntries(Object.entries(store.getState().home.removals).map(([id, entry]) => [id, entry.reach]));

async function press(button: HTMLElement) {
  await act(async () => void fireEvent.click(button));
}
async function menu(trigger: HTMLElement, item: string | RegExp) {
  act(() => void fireEvent.keyDown(trigger, { key: "Enter" }));
  await press(await screen.findByRole("menuitem", { name: item }));
}
const rowMenu = (id: string) => screen.getByRole("button", { name: new RegExp(`(Actions|More actions) for .*${id}`) });
const undo = async () => press((await screen.findAllByRole("button", { name: "Undo" })).at(-1)!);
const select = async (id: string) => press(screen.getByRole("checkbox", { name: new RegExp(`Title ${id}`) }));

describe("Library", () => {
  it("records an archive everywhere, and its Undo clears it", async () => {
    library([save("one")]);
    await menu(rowMenu("one"), "Archive");
    expect(reaches()).toEqual({ one: "everywhere" });
    await undo();
    expect(reaches()).toEqual({});
  });

  it("records Mark as read for the story only, and Mark as unread clears it", async () => {
    library([save("one")]);
    await menu(rowMenu("one"), /Mark as read|Mark read/);
    expect(reaches()).toEqual({ one: "story" });
    await menu(rowMenu("one"), /Mark as unread|Mark unread/);
    expect(reaches()).toEqual({});
  });

  it("restores an archived save, and keeps its story away when it was read", async () => {
    library([save("one"), save("two", { isRead: true })]);
    await menu(rowMenu("one"), "Archive");
    await menu(rowMenu("two"), "Archive");
    library([save("one", { isArchived: true }), save("two", { isArchived: true, isRead: true })], BookmarkScope.Archive);
    await menu(rowMenu("one"), /Restore/);
    await menu(rowMenu("two"), /Restore/);
    expect(reaches()).toEqual({ two: "story" });
  });

  it("counts every save of a bulk action that went through, and none that did not", async () => {
    vi.mocked(BookmarksClientAPI.update).mockImplementation(async (id) => {
      if (id === "two") throw new Error("offline");
      return save(id);
    });
    library([save("one"), save("two"), save("three")]);
    for (const id of ["one", "two", "three"]) await select(id);
    const bar = screen.getByRole("region", { name: "Selection actions" });
    await press(within(bar).getByRole("button", { name: /Archive/ }));
    expect(reaches()).toEqual({ one: "everywhere", three: "everywhere" });
  });

  it("records a bulk delete", async () => {
    library([save("one"), save("two")]);
    for (const id of ["one", "two"]) await select(id);
    await press(within(screen.getByRole("region", { name: "Selection actions" })).getByRole("button", { name: /Delete/ }));
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: /Delete/ }));
    expect(reaches()).toEqual({ one: "everywhere", two: "everywhere" });
  });

  it("records nothing for a write that lands after another account signed in", async () => {
    let land!: () => void;
    vi.mocked(BookmarksClientAPI.update).mockImplementation((id) => new Promise((resolve) => { land = () => resolve(save(id)); }));
    library([save("one")]);
    await menu(rowMenu("one"), "Archive");
    act(() => void store.dispatch(accountObserved("b")));
    await act(async () => land());
    expect(reaches()).toEqual({});
  });
});

describe("the reader", () => {
  it("records Mark as read for the story, and clears it on Mark as unread", async () => {
    detail(save("one"));
    await press(screen.getByRole("button", { name: "Mark as read" }));
    expect(reaches()).toEqual({ one: "story" });
    await press(await screen.findByRole("button", { name: "Mark as unread" }));
    expect(reaches()).toEqual({});
  });

  it("records nothing when the write fails", async () => {
    vi.mocked(BookmarksClientAPI.markRead).mockRejectedValue(new Error("offline"));
    detail(save("one"));
    await press(screen.getByRole("button", { name: "Mark as read" }));
    expect(reaches()).toEqual({});
  });

  it("drops a deleted save from Home, still opens Library, and Home opens at the next story", async () => {
    const items = ["one", "two", "three"].map((id) => FeedItemFromJSON({ type: "own_save", bookmark: { ...save(id), createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() } }));
    const home = (
      <HomeView viewerId="a" newUser={false} rail={{ topics: [], people: [] }} entries={toHomeEntries(items, NOW)}
        sections={toHomeSections([HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: [{ type: "own_save", bookmark: { ...save("four"), createdAt: NOW.toISOString() } }] })], NOW)} />
    );
    show(home);
    const link = document.querySelector<HTMLAnchorElement>('a[href="/bookmarks/two"]')!;
    link.addEventListener("click", (event) => event.preventDefault());
    await press(link);
    detail(save("two"));
    await menu(screen.getByRole("button", { name: /More/ }), /Delete/);
    expect(BookmarksClientAPI.remove).not.toHaveBeenCalled();
    await press(within(screen.getByRole("dialog", { name: "Delete this save?" })).getByRole("button", { name: "Delete" }));
    expect(router.push).toHaveBeenCalledWith("/my/library");
    show(home);
    expect([...document.querySelectorAll<HTMLElement>("[data-home-row]")].map((row) => row.dataset.homeRow)).toEqual(["bookmark:one", "bookmark:three"]);
    expect(document.activeElement?.getAttribute("href")).toBe("/bookmarks/three");
  });

  it("carries a like back to the held row", async () => {
    vi.spyOn(BookmarksClientAPI, "like").mockResolvedValue({ likeCount: 7, isLikedByCurrentUser: true } as never);
    detail(save("one"));
    await press(screen.getAllByRole("button", { name: /like/i })[0]);
    await waitFor(() => expect(store.getState().home.likes["bookmark:one"]?.confirmed).toMatchObject({ liked: true, count: 7 }));
  });
});
