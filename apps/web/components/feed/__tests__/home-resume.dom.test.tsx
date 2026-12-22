import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, within } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContinueReadingItemFromJSON, FeedItemFromJSON, HomeSectionFromJSON } from "@cosmic-dolphin/api-client";

import { makeStore, type AppStore } from "@/lib/store";
import { accountObserved, sendHomeFeedback } from "@/lib/store/slices/homeSlice";
import { ToastProvider } from "@/components/ui/toast";
import { HomeView, type HomeViewProps } from "../home-view";
import { toHomeEntries, toHomeResume, toHomeSections } from "../home-data";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/my/dashboard" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const NOW = new Date("2026-12-20T12:00:00Z");
const HOURS = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOURS).toISOString();
const HERO = "https://pictures.example/hero.jpg";

type Raw = Record<string, unknown>;
const bookmark = (id: string, more: Raw = {}) => ({
  id,
  userId: "a",
  title: `Title ${id}`,
  sourceUrl: `https://${id}.example/post`,
  createdAt: ago(72),
  updatedAt: ago(72),
  processingStatus: "completed",
  ...more,
});
const saved = (id: string, more: Raw = {}, extra: Raw = {}) => ({ type: "own_save", bookmark: bookmark(id, more), ...extra });
const resumeOf = (id: string, percent: number, more: Raw = {}, extra: Raw = {}) =>
  toHomeResume([ContinueReadingItemFromJSON({ bookmark: bookmark(id, more), progress: { bookmarkId: id, percent, updatedAt: ago(1) }, ...extra })], NOW)[0];
const recent = (...items: Raw[]) =>
  toHomeSections([HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items })], NOW);

let store: AppStore;
let root: Root;
let container: HTMLElement;

beforeEach(() => {
  store = makeStore();
  store.dispatch(accountObserved("a"));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function home(props: Partial<HomeViewProps> = {}) {
  act(() =>
    root.render(
      <Provider store={store}>
        <ToastProvider>
          <HomeView viewerId="a" newUser={false} offline entries={toHomeEntries([FeedItemFromJSON(saved("story"))], NOW)} rail={{ topics: [], people: [] }} {...props} />
        </ToastProvider>
      </Provider>,
    ),
  );
}
const shelf = () => document.querySelector<HTMLElement>('[data-home-block="recent_saves"]')!;
const cards = () => within(shelf()).getAllByRole("link");
const hrefs = () => cards().map((card) => card.getAttribute("href"));

describe("the Jump back in shelf", () => {
  it("leads with in-progress saves, drops them from the newest, and names the mix", () => {
    home({
      sections: recent(saved("n1"), saved("p1"), saved("n2")),
      resume: [resumeOf("p1", 40), resumeOf("p2", 10)],
    });
    expect(within(shelf()).getByRole("heading", { level: 2 }).textContent).toBe("Jump back in");
    expect(within(shelf()).getByText("2 in progress · 2 newest")).toBeTruthy();
    expect(hrefs()).toEqual(["/bookmarks/p1", "/bookmarks/p2", "/bookmarks/n1", "/bookmarks/n2"]);
    expect(screen.queryByText("Pick up where you left off")).toBeNull();
  });

  it("omits the newest count when nothing else is left", () => {
    home({ sections: recent(saved("p1")), resume: [resumeOf("p1", 40)] });
    expect(within(shelf()).getByText("1 in progress")).toBeTruthy();
  });

  it("keeps the server's title and no subline without in-progress saves", () => {
    home({ sections: recent(saved("n1")), resume: [] });
    expect(within(shelf()).getByRole("heading", { level: 2 }).textContent).toBe("Your last saves");
    expect(shelf().textContent).not.toContain("in progress");
  });

  it("appears at the top without a recent-saves section", () => {
    home({ sections: [], resume: [resumeOf("p1", 40)] });
    expect(within(shelf()).getByRole("heading", { level: 2 }).textContent).toBe("Jump back in");
    expect(hrefs()).toEqual(["/bookmarks/p1"]);
    expect(document.querySelector("[data-home-block]")).toBe(shelf());
  });

  it("opens an in-progress save in the reader and shows how far along it is", () => {
    home({ sections: [], resume: [resumeOf("p1", 40, { metadata: { readingTime: 10 } })] });
    const [card] = cards();
    expect(card.getAttribute("href")).toBe("/bookmarks/p1");
    expect(card.textContent).toContain("6 min left · 40% read");
    // The meter is decorative: the link is named by its words, not by a bare "40".
    expect(screen.getByRole("link", { name: /^\D.*6 min left · 40% read$/ })).toBe(card);
  });

  it("shows only the percentage when the reading time is unknown", () => {
    home({ sections: [], resume: [resumeOf("p1", 40)] });
    expect(cards()[0].textContent).toContain("40% read");
    expect(cards()[0].textContent).not.toContain("min left");
  });

  it("counts a nearly finished save as one minute left", () => {
    home({ sections: [], resume: [resumeOf("p1", 99, { metadata: { readingTime: 3 } })] });
    expect(cards()[0].textContent).toContain("1 min left · 99% read");
  });

  it("hides an in-progress card once its save is removed, and falls back to the server's title", () => {
    home({ sections: recent(saved("n1")), resume: [resumeOf("p1", 40)] });
    act(() => void store.dispatch(sendHomeFeedback({ ownerId: "a", request: { kind: "not_interested", bookmarkId: "p1" }, send: async () => undefined })));
    expect(hrefs()).toEqual(["/bookmarks/n1"]);
    expect(within(shelf()).getByRole("heading", { level: 2 }).textContent).toBe("Your last saves");
  });
});

describe("a picture-first card", () => {
  const show = (...items: Raw[]) => {
    home({ sections: recent(...items), resume: [] });
    return cards();
  };

  it("uses the server's image, and the source's initial panel without one or when it fails", () => {
    const [withImage, without] = show(saved("one", {}, { image: HERO }), saved("two"));
    expect(withImage.querySelector("img")!.getAttribute("src")).toBe(HERO);
    expect(withImage.querySelector("[data-hero-fallback]")).toBeNull();
    expect(without.querySelector("img")).toBeNull();
    expect(without.querySelector("[data-hero-fallback]")!.textContent).toContain("two.example");
    expect(without.querySelector("[data-hero-fallback]")!.textContent).toMatch(/^T/);
    act(() => void fireEvent.error(withImage.querySelector("img")!));
    expect(withImage.querySelector("img")).toBeNull();
    expect(withImage.querySelector("[data-hero-fallback]")).toBeTruthy();
  });

  it("marks a recent unread save New, and a read one Read", () => {
    const [fresh, old, read] = show(
      saved("fresh", { createdAt: ago(2) }),
      saved("old", { createdAt: ago(30) }),
      saved("read", { createdAt: ago(2), isRead: true }),
    );
    expect(within(fresh).getByText("New")).toBeTruthy();
    expect(within(old).queryByText("New")).toBeNull();
    expect(within(read).queryByText("New")).toBeNull();
    expect(within(read).getByText("Read")).toBeTruthy();
    expect(read.querySelector("svg")).toBeTruthy();
  });

  it("shows the reading time when known and no footer otherwise", () => {
    const [timed, untimed] = show(saved("timed", { metadata: { readingTime: 7 } }), saved("untimed"));
    expect(timed.textContent).toContain("7 min read");
    expect(untimed.textContent).not.toContain("min read");
    expect(untimed.textContent).not.toContain("Read");
  });

  it("keeps failed and private saves plain", () => {
    const [failed, hidden] = show(
      saved("failed", { processingStatus: "failed", createdAt: ago(2), metadata: { readingTime: 5 } }, { image: HERO }),
      saved("hidden", { isPrivateLink: true, createdAt: ago(2), isRead: true }),
    );
    for (const card of [failed, hidden]) {
      expect(card.querySelector("img")).toBeNull();
      expect(card.querySelector("[data-hero-fallback]")).toBeTruthy();
      expect(card.textContent).not.toMatch(/New|Read|min read/);
    }
    expect(failed.textContent).toContain("Title failed");
  });

  it("titles a card with its headline when one was sent", () => {
    const [card] = show(saved("one", {}, { lead: { headline: "A better headline", opener: "Why." } }));
    expect(card.textContent).toContain("A better headline");
    expect(card.textContent).not.toContain("Title one");
  });
});
