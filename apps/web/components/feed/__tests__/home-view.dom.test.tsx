import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent as domEvent, screen, waitFor, within } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedItemFromJSON, FeedScope, HomeSectionFromJSON, type FeedItem } from "@cosmic-dolphin/api-client";

import cases from "../../../../mobile/dev/home-row-cases.json";
import { makeStore, type AppStore } from "@/lib/store";
import { ToastProvider } from "@/components/ui/toast";
import { HomeView, type HomeViewProps } from "../home-view";
import { toHomeEntries, toHomeShelves, type HomeEntry } from "../home-data";
import { FeedClientAPI } from "@/lib/api/feed-client";
import { AccountObserver } from "@/components/providers/account-observer";
import { nextHomeSequence } from "@/lib/store/slices/homeSlice";


(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const realFetch = globalThis.fetch;
const mounted: { root: Root; container: HTMLElement }[] = [];

function render(element: React.ReactElement) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  act(() => root.render(element));
  const handle = { root, container };
  mounted.push(handle);
  return {
    container,
    rerender: (next: React.ReactElement) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
      mounted.splice(mounted.indexOf(handle), 1);
    },
  };
}

function cleanup() {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
}

const fireEvent = {
  click: (element: Element) => act(() => void domEvent.click(element)),
  submit: (element: Element) => act(() => void domEvent.submit(element)),
};

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/my/dashboard" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

let session: { user: { id: string }; access_token: string } | null = null;
let bootstrapSnapshot: { session: { user: { id: string }; access_token: string } | null } | undefined;
let authListener: ((event: string, next: { user: { id: string }; access_token: string } | null) => void) | undefined;
let sessionGate: Promise<void> = Promise.resolve();
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (listener: NonNullable<typeof authListener>) => { authListener = listener; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
      getSession: async () => {
        const snapshot = bootstrapSnapshot;
        await sessionGate;
        return { data: { session: snapshot ? snapshot.session : session } };
      },
    },
  }),
}));

interface Sent {
  method: string;
  url: string;
  auth?: string;
  resolve: (status: number, body?: unknown) => void;
}
let sent: Sent[] = [];

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = "https://api.test";
  session = { user: { id: "reader-a" }, access_token: "token-a" };
  sessionGate = Promise.resolve();
  authListener = undefined;
  bootstrapSnapshot = undefined;
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((resolve) => {
        const headers = new Headers(init?.headers);
        sent.push({
          method: init?.method ?? "GET",
          url: String(input),
          auth: headers.get("Authorization") ?? undefined,
          resolve: (status, body) => resolve(respond(status, body)),
        });
      });
    })
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
  router.push.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const NOW = new Date(cases.now);

function entriesFor(items: unknown[], readSeq?: number): HomeEntry[] {
  return toHomeEntries(items.map((item) => FeedItemFromJSON(item) as FeedItem), NOW, readSeq);
}

const ALL_ROWS = entriesFor([...cases.rows.map((row) => row.item), cases.digest.item]);

function view(props: Partial<HomeViewProps> = {}): React.ReactElement {
  return (
    <HomeView
      scope={FeedScope.ForYou}
      viewerId="reader-a"
      entries={ALL_ROWS}
      computedAt={NOW}
      newUser={false}
      rail={{ continueReading: [], topics: [], people: [] }}
      {...props}
    />
  );
}

function mount(store: AppStore, element: React.ReactElement) {
  return render(
    <Provider store={store}>
      <ToastProvider>{element}</ToastProvider>
    </Provider>
  );
}

function spoken(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll("[aria-hidden='true']").forEach((node) => node.remove());
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
}

function rowFor(key: string): HTMLElement {
  const row = document.querySelector<HTMLElement>(`[data-home-row="${key}"]`);
  if (!row) throw new Error(`No Home row ${key}`);
  return row;
}

const CONTROL = {
  expand: (el: HTMLElement) => /^(Expand|Collapse) (brief|page description): /.test(el.getAttribute("aria-label") ?? ""),
  like: (el: HTMLElement) => /^Like on |^Likes unavailable$/.test(el.getAttribute("aria-label") ?? ""),
  comment: (el: HTMLElement) => (el.getAttribute("aria-label") ?? "").startsWith("Comments on "),
  save: (el: HTMLElement) => /^(Save|Saved)$/.test(el.textContent ?? ""),
  share: (el: HTMLElement) => (el.getAttribute("aria-label") ?? "").startsWith("Share on "),
  more: (el: HTMLElement) => (el.getAttribute("aria-label") ?? "").startsWith("More actions for "),
} as const;

function controlsOf(row: HTMLElement): string[] {
  return [...row.querySelectorAll<HTMLElement>("button")].flatMap((button) => {
    const name = (Object.keys(CONTROL) as (keyof typeof CONTROL)[]).find((key) => CONTROL[key](button));
    return name ? [name] : [];
  });
}

describe("every Home row case", () => {
  it.each(cases.rows)("$name", ({ item, expect: want }) => {
    mount(makeStore(), view());
    const row = rowFor(`bookmark:${item.bookmark!.id}`);
    const scope = within(row);

    const heading = scope.getByRole("heading", { level: 3 });
    expect(heading.textContent).toBe(want.headline);
    const headline = heading.querySelector("a");
    if (want.opens === "owner") expect(headline?.getAttribute("href")).toBe(`/bookmarks/${item.bookmark!.id}`);
    if (want.opens === "public") expect(headline?.getAttribute("href")).toBe(want.webHref ?? `/s/${want.slug}`);
    if (want.opens === "unavailable") expect(headline).toBeNull();

    const source = want.sourceUrl
      ? scope.getByRole("link", { name: `Open original source: ${want.source}` })
      : scope.getByText(want.source);
    if (want.sourceUrl) {
      expect(source.getAttribute("href")).toBe(want.sourceUrl);
      expect(source.getAttribute("target")).toBe("_blank");
      expect(source.getAttribute("rel")).toContain("noopener");
    }
    expect(source.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(scope.getAllByText(want.age)).toHaveLength(1);
    expect(row.textContent!.split(want.source).length - 1).toBe(want.headline.includes(want.source) ? 2 : 1);

    if (want.text.kind === "cosmic" || want.text.kind === "publisher") {
      const brief = scope.getByText((_, el) => el?.tagName === "P" && (el.textContent ?? "").endsWith(want.text.shown!));
      expect(heading.compareDocumentPosition(brief) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      if (want.text.kind === "publisher") expect(brief.textContent).toBe(`${want.text.label} · ${want.text.shown}`);
    }
    if (want.text.kind === "failed") {
      expect(scope.getByText("Cosmic couldn't read this page.")).toBeTruthy();
      expect(scope.getByRole("link", { name: "Open original" }).getAttribute("href")).toBe(want.sourceUrl);
    }
    if (want.text.kind === "private") expect(row.textContent).toContain("Private link. Cosmic couldn't read this page. Your title is shown.");
    for (const text of want.absent ?? []) expect(row.textContent).not.toContain(text);

    if (want.attribution) {
      const attribution = scope.getByText((_, el) => el?.tagName === "P" && spoken(el) === want.attribution);
      expect(heading.compareDocumentPosition(attribution) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    expect(controlsOf(row)).toEqual(want.controls);
    const like = [...row.querySelectorAll<HTMLButtonElement>("button")].find(CONTROL.like);
    if (want.like.known === false) {
      expect(like?.getAttribute("aria-label")).toBe("Likes unavailable");
      expect(like?.disabled).toBe(true);
    } else if (like) {
      expect(like.getAttribute("aria-pressed")).toBe(String(want.like.liked));
      expect(like.textContent).toBe(want.like.count ? String(want.like.count) : "");
    }

    expect(row.querySelectorAll("img")).toHaveLength(0);
    for (const removed of ["you saved this", "Why this appeared", "In your library", "min read", "urbanism", "You saved this and haven't opened it yet."]) {
      expect(row.textContent).not.toContain(removed);
    }
  });

  it("renders one list: no lead, no More for you, digest in place after the promoted bookmark", () => {
    mount(makeStore(), view({ entries: entriesFor(cases.order.items) }));
    expect(screen.queryByText("More for you")).toBeNull();
    expect([...document.querySelectorAll("[data-home-row]")].map((el) => el.getAttribute("data-home-row"))).toEqual(cases.order.expect);
    expect(document.querySelectorAll("h2 [data-home-row], h2 a")).toHaveLength(0);
  });

  it("keeps a digest's text, key points, all six sources and only its Like", () => {
    mount(makeStore(), view());
    const digest = rowFor("digest:dg-six");
    const scope = within(digest);
    const heading = scope.getByRole("heading", { level: 3 });
    expect(heading.textContent).toBe(cases.digest.expect.heading);
    expect(heading.querySelector("a")).toBeNull();
    expect(digest.textContent).toContain(cases.digest.expect.summary);
    for (const point of cases.digest.expect.keyPoints) expect(digest.textContent).toContain(point);
    const sources = scope.getAllByRole("link", { name: /^Open digest source: / });
    expect(sources.map((link) => link.getAttribute("href"))).toEqual(cases.digest.expect.sources.map((id) => `/bookmarks/${id}`));
    expect(sources.map((link) => link.getAttribute("title"))).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Source title ${n}`));
    expect(digest.textContent).not.toContain("more");
    expect(controlsOf(digest)).toEqual(["like"]);
  });
});

describe("Home sections", () => {
  const caseItem = (id: string) => cases.rows.find((row) => row.item.bookmark!.id === id)!.item;
  const shelves = (...sections: { kind: string; title: string; ids: string[] }[]) =>
    toHomeShelves(sections.map(({ kind, title, ids }) => HomeSectionFromJSON({ kind, title, items: ids.map(caseItem) })), NOW);
  const listed = () => [...document.querySelectorAll("[data-home-row]")].map((el) => el.getAttribute("data-home-row"));
  const CAUGHT_UP = "You're caught up for now.";

  it("renders every server shelf in order, titled by the server, above the ranked list", () => {
    mount(makeStore(), view({
      sections: shelves(
        { kind: "recent_saves", title: "Your last saves", ids: ["own-public", "own-multi"] },
        { kind: "a_future_kind", title: "Back in rotation", ids: ["no-text"] },
      ),
    }));

    const titles = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(titles.slice(0, 2)).toEqual(["Your last saves", "Back in rotation"]);
    const recent = screen.getByRole("region", { name: "Your last saves" });
    const cards = within(recent).getAllByRole("link");
    expect(cards.map((card) => card.getAttribute("href"))).toEqual(["/bookmarks/own-public", "/bookmarks/own-multi"]);
    expect(cards.map(spoken)).toEqual([
      "Why protected bike lanes are cheaper than they look own-public.example 2d ago",
      "Main streets that banished cars didn’t lose shoppers. Most gained them. own-multi.example 3w ago",
    ]);
    expect(within(screen.getByRole("region", { name: "Back in rotation" })).getAllByRole("link").map((card) => card.getAttribute("href"))).toEqual(["/bookmarks/no-text"]);
    const feed = screen.getByRole("region", { name: "Feed" });
    expect(recent.compareDocumentPosition(feed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("does not repeat a shelved bookmark in the ranked list", () => {
    mount(makeStore(), view({ sections: shelves({ kind: "recent_saves", title: "Your last saves", ids: ["own-multi", "own-public"] }) }));

    const shown = listed();
    expect(shown).not.toContain("bookmark:own-multi");
    expect(shown).not.toContain("bookmark:own-public");
    expect(shown).toEqual(ALL_ROWS.map((entry) => entry.key).filter((key) => key !== "bookmark:own-multi" && key !== "bookmark:own-public"));
  });

  it("shows no empty panel when every ranked row is already on a shelf", () => {
    mount(makeStore(), view({
      entries: entriesFor([caseItem("own-multi"), caseItem("own-public")]),
      sections: shelves({ kind: "recent_saves", title: "Your last saves", ids: ["own-public", "own-multi"] }),
    }));

    expect(listed()).toEqual([]);
    expect(screen.queryByText(CAUGHT_UP)).toBeNull();
    expect(screen.getByText("That's everything for now.")).toBeTruthy();
  });

  it("still says caught up when nothing was ranked at all", () => {
    mount(makeStore(), view({
      entries: [],
      sections: shelves({ kind: "recent_saves", title: "Your last saves", ids: ["own-multi"] }),
    }));

    expect(screen.getByText(CAUGHT_UP)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Your last saves" })).toBeTruthy();
  });
});

describe("Expand", () => {
  const KEY = "bookmark:own-multi";
  const FULL = cases.rows[0].expect.text.full!;
  const FIRST = cases.rows[0].expect.text.shown;

  function brief() {
    return within(rowFor(KEY)).getByText((_, el) => el?.tagName === "P" && (el.textContent === FULL || el.textContent === FIRST));
  }

  it("reveals the rest of the brief in place, with no request, storage write or navigation", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    mount(makeStore(), view());
    const button = within(rowFor(KEY)).getByRole("button", { name: /^Expand brief: / });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(brief().id);
    expect(brief().textContent).toBe(FIRST);

    button.focus();
    fireEvent.click(button);

    expect(brief().textContent).toBe(FULL);
    const collapse = within(rowFor(KEY)).getByRole("button", { name: /^Collapse brief: / });
    expect(collapse.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(collapse);
    expect(rowFor(KEY).textContent).not.toContain("Publisher text that must not show.");
    expect(sent).toHaveLength(0);
    expect(setItem).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();

    fireEvent.click(collapse);
    expect(brief().textContent).toBe(FIRST);
    setItem.mockRestore();
  });

  it("labels a publisher description's control as such", () => {
    mount(makeStore(), view());
    expect(within(rowFor("bookmark:publisher")).getByRole("button", { name: /^Expand page description: / })).toBeTruthy();
  });

  it("survives leaving Home and coming back, and a fresh read of the same entry", () => {
    const store = makeStore();
    const first = mount(store, view());
    fireEvent.click(within(rowFor(KEY)).getByRole("button", { name: /^Expand brief: / }));
    first.unmount();

    const back = mount(store, view({ entries: entriesFor([...cases.rows.map((row) => row.item)], nextHomeSequence()) }));
    expect(brief().textContent).toBe(FULL);
    back.rerender(
      <Provider store={store}>
        <ToastProvider>{view({ entries: entriesFor([cases.rows[3].item, cases.rows[0].item]) })}</ToastProvider>
      </Provider>
    );
    expect(brief().textContent).toBe(FULL);
  });

  it("clears on a scope change, and does not come back with the first scope", () => {
    const store = makeStore();
    const forYou = mount(store, view());
    fireEvent.click(within(rowFor(KEY)).getByRole("button", { name: /^Expand brief: / }));
    forYou.unmount();

    const following = mount(store, view({ scope: FeedScope.Following }));
    expect(brief().textContent).toBe(FIRST);
    following.unmount();

    mount(store, view({ scope: FeedScope.ForYou }));
    expect(brief().textContent).toBe(FIRST);
  });

  it("clears for another account in the same render, and stays cleared on A → B → A", () => {
    const store = makeStore();
    const a = mount(store, view());
    fireEvent.click(within(rowFor(KEY)).getByRole("button", { name: /^Expand brief: / }));
    expect(brief().textContent).toBe(FULL);

    const rerender = (viewerId: string) =>
      a.rerender(
        <Provider store={store}>
          <ToastProvider>{view({ viewerId })}</ToastProvider>
        </Provider>
      );
    rerender("reader-b");
    expect(brief().textContent).toBe(FIRST);
    rerender("reader-a");
    expect(brief().textContent).toBe(FIRST);
  });

  it("updates refreshed entries without losing expansion", () => {
    const store = makeStore();
    const mounted = mount(store, view());
    fireEvent.click(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Expand brief:/ }));
    const changed = entriesFor(cases.rows.map(row => row.item)).map(entry => entry.key === "bookmark:own-multi" ? { ...entry, title: "Refreshed complete headline" } : entry);
    mounted.rerender(<Provider store={store}><ToastProvider>{view({ entries: changed })}</ToastProvider></Provider>);
    expect(within(rowFor("bookmark:own-multi")).getByText("Refreshed complete headline")).toBeTruthy();
    expect(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Collapse brief:/ })).toBeTruthy();
  });

  it("hydrates collapsed from the server render, then restores browser memory", async () => {
    const store = makeStore();
    const client = mount(store, view());
    fireEvent.click(within(rowFor(KEY)).getByRole("button", { name: /^Expand brief: / }));
    client.unmount();

    const tree = (s: AppStore) => (
      <Provider store={s}>
        <ToastProvider>{view()}</ToastProvider>
      </Provider>
    );
    const html = renderToString(tree(makeStore()));
    expect(html).toContain(FIRST);
    expect(html).not.toContain(FULL);

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let root: Root | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, tree(store));
      });
      expect(errors).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(within(container.querySelector<HTMLElement>(`[data-home-row="${KEY}"]`)!).getByText(FULL)).toBeTruthy()
      );
    } finally {
      errors.mockRestore();
      act(() => root?.unmount());
      container.remove();
    }
  });
});

describe("root account observation", () => {
  it("never commits another owner's server rows while the known SDK owner is still A", async () => {
    const store = makeStore();
    const paints: { owner: string | null; privateB: boolean }[] = [];
    function Audit() {
      React.useLayoutEffect(() => { paints.push({ owner: store.getState().home.ownerId, privateB: document.body.textContent!.includes("Private B headline") }); });
      return null;
    }
    const b = entriesFor([{ ...cases.rows[0].item, bookmark: { ...cases.rows[0].item.bookmark, id: "private-b", userId: "reader-b", title: "Private B headline" } }]);
    const root = (ownerId: string) => <Provider store={store}><ToastProvider><AccountObserver ownerId={ownerId} />{view({ viewerId: ownerId, entries: ownerId === "reader-b" ? b : ALL_ROWS })}<Audit /></ToastProvider></Provider>;
    const mounted = render(root("reader-a"));
    await act(async () => undefined);
    let release!: () => void;
    sessionGate = new Promise(resolve => { release = resolve; });
    mounted.rerender(root("reader-b"));
    expect(paints.filter(paint => paint.owner === "reader-a").every(paint => !paint.privateB)).toBe(true);
    await act(async () => release());
  });

  it("never submits the first-save form with the next owner's credentials", async () => {
    const store = makeStore();
    render(<Provider store={store}><ToastProvider><AccountObserver ownerId="reader-a" />{view({ entries: [], newUser: true })}</ToastProvider></Provider>);
    await act(async () => undefined);
    const field = screen.getByRole("textbox", { name: "Link to save" });
    act(() => void domEvent.input(field, { target: { value: "https://private-a.example/paste" } }));
    let release!: () => void;
    sessionGate = new Promise(resolve => { release = resolve; });
    fireEvent.submit(field.closest("form")!);
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    await act(async () => release());
    expect(sent).toHaveLength(0);
    expect(store.getState().bookmarks.captures).toHaveLength(0);
    expect(screen.queryByText("Couldn't save that")).toBeNull();
  });

  it.each([200, 500])("drops A's pending capture and late completion after B's feed and A's return, status=%s", async status => {
    const store = makeStore();
    const root = (ownerId: string, newUser: boolean) => <Provider store={store}><ToastProvider><AccountObserver ownerId={ownerId} />{view({ viewerId: ownerId, entries: [], newUser })}</ToastProvider></Provider>;
    const mounted = render(root("reader-a", true));
    await act(async () => undefined);
    const field = screen.getByRole("textbox", { name: "Link to save" });
    act(() => void domEvent.input(field, { target: { value: "https://private-a.example/paste" } }));
    fireEvent.submit(field.closest("form")!);
    await waitFor(() => expect(sent).toHaveLength(2));
    mounted.rerender(root("reader-a", false));
    expect(document.querySelector('a[href="https://private-a.example/paste"]')).toBeTruthy();
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    mounted.rerender(root("reader-b", false));
    expect(document.querySelector('a[href="https://private-a.example/paste"]')).toBeNull();
    await act(async () => { session = { user: { id: "reader-a" }, access_token: "token-a" }; authListener?.("SIGNED_IN", session); });
    mounted.rerender(root("reader-a", false));
    expect(document.querySelector('a[href="https://private-a.example/paste"]')).toBeNull();
    await act(async () => {
      sent.find(request => request.url.endsWith("/preview"))!.resolve(200, { metadata: { title: "Private A preview" } });
      sent.find(request => !request.url.endsWith("/preview"))!.resolve(status, status === 200 ? { bookmark: { ...cases.rows[0].item.bookmark, id: "captured-a", title: "Accepted A capture" }, message: "Created", alreadySaved: false } : { error: "Private A error" });
    });
    expect(store.getState().bookmarks.captures).toHaveLength(0);
    expect(store.getState().bookmarks.createError).toBeNull();
    expect(screen.queryByText("Private A preview")).toBeNull();
    expect(screen.queryByText("Accepted A capture")).toBeNull();
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.queryByText("Couldn't save that")).toBeNull();
  });

  it("retains a pending capture and its acknowledgment on same-owner token refresh", async () => {
    const store = makeStore();
    const root = (newUser: boolean) => <Provider store={store}><ToastProvider><AccountObserver ownerId="reader-a" />{view({ entries: [], newUser })}</ToastProvider></Provider>;
    const mounted = render(root(true));
    await act(async () => undefined);
    const field = screen.getByRole("textbox", { name: "Link to save" });
    act(() => void domEvent.input(field, { target: { value: "https://private-a.example/paste" } }));
    fireEvent.submit(field.closest("form")!);
    await waitFor(() => expect(sent).toHaveLength(2));
    mounted.rerender(root(false));
    await act(async () => { session = { user: { id: "reader-a" }, access_token: "refreshed-token-a" }; authListener?.("TOKEN_REFRESHED", session); });
    expect(document.querySelector('a[href="https://private-a.example/paste"]')).toBeTruthy();
    expect(store.getState().bookmarks.createLoading).toBe(true);
    await act(async () => sent.find(request => !request.url.endsWith("/preview"))!.resolve(200, { bookmark: { ...cases.rows[0].item.bookmark, id: "captured-a", title: "Accepted A capture" }, message: "Created", alreadySaved: false }));
    expect(store.getState().bookmarks.captures[0]).toMatchObject({ status: "saved", bookmarkId: "captured-a", title: "Accepted A capture" });
  });

  it("purges Home state during A → B → A away from Home", async () => {
    const store = makeStore();
    const root = (showHome: boolean) => <Provider store={store}><ToastProvider><AccountObserver ownerId="reader-a" />{showHome ? view() : <p>Library destination</p>}</ToastProvider></Provider>;
    const mounted = render(root(true));
    await act(async () => undefined);
    fireEvent.click(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Expand brief:/ }));
    mounted.rerender(root(false));
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    await act(async () => { session = { user: { id: "reader-a" }, access_token: "token-a" }; authListener?.("SIGNED_IN", session); });
    mounted.rerender(root(true));
    expect(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Expand brief:/ })).toBeTruthy();
  });

  it("rereads the session when server owner props change without an auth event", async () => {
    const store = makeStore();
    const root = (ownerId: string | null, showHome: boolean) => <Provider store={store}><ToastProvider><AccountObserver ownerId={ownerId} />{showHome ? view() : <p>Signed out destination</p>}</ToastProvider></Provider>;
    const mounted = render(root("reader-a", true));
    await act(async () => undefined);
    fireEvent.click(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Expand brief:/ }));
    session = null;
    await act(async () => mounted.rerender(root(null, false)));
    session = { user: { id: "reader-a" }, access_token: "token-a" };
    await act(async () => mounted.rerender(root("reader-a", true)));
    expect(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Expand brief:/ })).toBeTruthy();
  });

  it("binds feedback to the captured owner before its auth lookup finishes", async () => {
    let release!: () => void;
    sessionGate = new Promise(resolve => { release = resolve; });
    const write = FeedClientAPI.notInterested("own-multi", "reader-a").catch(() => "owner changed");
    session = { user: { id: "reader-b" }, access_token: "token-b" };
    await act(async () => release());
    expect(await write).toBe("owner changed");
    expect(sent).toHaveLength(0);
  });

  it("drops a Share completion after the auth owner changes", async () => {
    let release!: () => void;
    const copied = new Promise<void>(resolve => { release = resolve; });
    Object.assign(navigator, { clipboard: { writeText: vi.fn(() => copied) } });
    render(<Provider store={makeStore()}><ToastProvider><AccountObserver ownerId="reader-a" />{view()}</ToastProvider></Provider>);
    await act(async () => undefined);
    fireEvent.click(within(rowFor("bookmark:followed-single")).getByRole("button", { name: /^Share on / }));
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    await act(async () => release());
    expect(screen.queryByText("Link copied")).toBeNull();
  });

  it("clears an active comment form and never posts its text as another owner", async () => {
    const store = makeStore();
    render(<Provider store={store}><ToastProvider><AccountObserver ownerId="reader-a" />{view()}</ToastProvider></Provider>);
    await act(async () => undefined);
    fireEvent.click(within(rowFor("bookmark:own-multi")).getByRole("button", { name: /^Comments on / }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(200, { comments: [], commentCount: 0 }));
    const field = screen.getByRole("textbox", { name: "Add a comment" });
    act(() => void domEvent.input(field, { target: { value: "Private draft for A" } }));
    let release!: () => void;
    sessionGate = new Promise(resolve => { release = resolve; });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    await act(async () => release());
    expect(sent.filter(request => request.method === "POST")).toHaveLength(0);
    await act(async () => { session = { user: { id: "reader-a" }, access_token: "token-a" }; authListener?.("SIGNED_IN", session); });
    expect(screen.queryByRole("textbox", { name: "Add a comment" })).toBeNull();
  });

  it("rejects an initial session read that finishes after a newer auth event", async () => {
    let release!: () => void;
    sessionGate = new Promise(resolve => { release = resolve; });
    bootstrapSnapshot = { session };
    render(<Provider store={makeStore()}><ToastProvider><AccountObserver ownerId="reader-a" />{view()}</ToastProvider></Provider>);
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    await act(async () => release());
    expect(screen.queryByText(cases.rows[0].expect.headline)).toBeNull();
  });

  it("hides the old account's rows on the auth event before new server props arrive", async () => {
    const store = makeStore();
    render(<Provider store={store}><ToastProvider><AccountObserver ownerId="reader-a" />{view()}</ToastProvider></Provider>);
    await act(async () => undefined);
    expect(screen.getByText(cases.rows[0].expect.headline)).toBeTruthy();
    await act(async () => { session = { user: { id: "reader-b" }, access_token: "token-b" }; authListener?.("SIGNED_IN", session); });
    expect(screen.queryByText(cases.rows[0].expect.headline)).toBeNull();
  });
});

describe("source links", () => {
  it("open the original without marking the bookmark read or opening the bookmark", () => {
    mount(makeStore(), view());
    const link = within(rowFor("bookmark:own-multi")).getByRole("link", { name: /^Open original source: / });
    fireEvent.click(link);
    expect(sent).toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
    expect(link.getAttribute("href")).not.toBe(rowFor("bookmark:own-multi").querySelector("h3 a")?.getAttribute("href"));
  });
});

describe("hearts", () => {
  const KEY = "bookmark:followed-single";
  const heart = () =>
    [...rowFor(KEY).querySelectorAll<HTMLButtonElement>("button")].find(CONTROL.like)!;

  it("starts from viewer truth, holds one write, and reconciles to the reply", async () => {
    mount(makeStore(), view());
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().textContent).toBe("14");

    fireEvent.click(heart());
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    expect(heart().textContent).toBe("15");
    expect(heart().disabled).toBe(true);
    fireEvent.click(heart());

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: "PUT", url: "https://api.test/bookmarks/followed-single/like", auth: "Bearer token-a" });

    await act(async () => sent[0].resolve(200, { likeCount: 21, isLikedByCurrentUser: true }));
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    expect(heart().textContent).toBe("21");
    expect(heart().disabled).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("rolls back to confirmed truth and says so when the write fails", async () => {
    mount(makeStore(), view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(500, { error: "nope" }));
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().textContent).toBe("14");
    expect(await screen.findByText("Couldn't update that like.")).toBeTruthy();
  });

  it("keeps a pending write through leaving Home, and an older read cannot overwrite the reply", async () => {
    const store = makeStore();
    const first = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    first.unmount();

    const back = mount(store, view());
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    expect(heart().disabled).toBe(true);
    await act(async () => sent[0].resolve(200, { likeCount: 15, isLikedByCurrentUser: true }));
    expect(heart().textContent).toBe("15");
    back.unmount();

    mount(store, view());
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    expect(heart().textContent).toBe("15");
    cleanup();

    const later = entriesFor(cases.rows.map((row) => row.item), nextHomeSequence()).map((entry) =>
      entry.key === KEY ? { ...entry, like: { known: true as const, liked: false, count: 12 } } : entry
    );
    mount(store, view({ entries: later }));
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().textContent).toBe("12");
  });

  it("refetches real server refreshes with an issued read boundary after an acknowledgment", async () => {
    const store = makeStore();
    const mounted = mount(store, view());
    const expand = [...rowFor("bookmark:own-multi").querySelectorAll<HTMLElement>("button")].find(CONTROL.expand)!;
    fireEvent.click(expand);
    expect(sent).toHaveLength(0);
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(200, { likeCount: 15, isLikedByCurrentUser: true }));
    const serverItems = (liked: boolean, count: number) => [...cases.rows.map(row => row.item), cases.digest.item].map(item =>
      "bookmark" in item && item.bookmark.id === "followed-single"
        ? { ...item, bookmark: { ...item.bookmark, likeCount: count, isLikedByCurrentUser: liked } }
        : item
    );
    const refresh = (items: ReturnType<typeof serverItems>) => mounted.rerender(
      <Provider store={store}><ToastProvider>{view({ entries: entriesFor(items) })}</ToastProvider></Provider>
    );
    const newer = serverItems(true, 16);
    refresh(newer);
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(1));
    const read = sent.find(request => request.method === "GET")!;
    expect(read).toMatchObject({ auth: "Bearer token-a" });
    expect(read.url).toContain("/bookmarks/feed");
    expect(heart().textContent).toBe("15");
    await act(async () => read.resolve(200, { items: newer, computedAt: NOW.toISOString() }));
    expect(heart().textContent).toBe("16");
    expect([...rowFor("bookmark:own-multi").querySelectorAll<HTMLElement>("button")].find(CONTROL.expand)?.getAttribute("aria-expanded")).toBe("true");
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    const unliked = serverItems(false, 12);
    refresh(unliked);
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(2));
    const second = sent.filter(request => request.method === "GET")[1];
    await act(async () => second.resolve(200, { items: unliked, computedAt: NOW.toISOString() }));
    expect(heart().textContent).toBe("12");
    expect(heart().getAttribute("aria-pressed")).toBe("false");
  });

  it("rejects an earlier client refresh when newer server inputs have already been read", async () => {
    const store = makeStore();
    const mounted = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(200, { likeCount: 15, isLikedByCurrentUser: true }));
    const items = [...cases.rows.map(row => row.item), cases.digest.item];
    const refresh = () => mounted.rerender(<Provider store={store}><ToastProvider>{view({ entries: entriesFor(items) })}</ToastProvider></Provider>);
    refresh();
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(1));
    refresh();
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(2));
    const reads = sent.filter(request => request.method === "GET");
    const reply = (count: number) => ({ items: items.map(item => "bookmark" in item && item.bookmark.id === "followed-single" ? { ...item, bookmark: { ...item.bookmark, likeCount: count, isLikedByCurrentUser: true } } : item) });
    await act(async () => reads[1].resolve(200, reply(17)));
    await act(async () => reads[0].resolve(200, reply(16)));
    expect(heart().textContent).toBe("17");
  });

  it("defers the owned refresh while offline and reads when connectivity returns", async () => {
    const store = makeStore();
    const first = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(200, { likeCount: 15, isLikedByCurrentUser: true }));
    first.unmount();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      mount(store, view());
      await act(async () => undefined);
      expect(sent.filter(request => request.method === "GET")).toHaveLength(0);
      online.mockReturnValue(true);
      act(() => void window.dispatchEvent(new Event("online")));
      await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(1));
      const items = [...cases.rows.map(row => row.item), cases.digest.item];
      await act(async () => sent.find(request => request.method === "GET")!.resolve(200, { items }));
      expect(heart().textContent).toBe("14");
    } finally {
      online.mockRestore();
    }
  });

  it("keeps loaded rows when the server refresh returns an error", () => {
    const store = makeStore();
    const mounted = mount(store, view());
    mounted.rerender(<Provider store={store}><ToastProvider>{view({ entries: [], error: "The feed could not be loaded." })}</ToastProvider></Provider>);
    expect(rowFor(KEY)).toBeTruthy();
    expect(screen.getByText("The feed could not be loaded.")).toBeTruthy();
  });

  it("keeps rows after a refreshed feed fails and retries the feed rather than its next page", async () => {
    const store = makeStore();
    const mounted = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => sent[0].resolve(200, { likeCount: 15, isLikedByCurrentUser: true }));
    mounted.rerender(<Provider store={store}><ToastProvider>{view({ entries: entriesFor(cases.rows.map(row => row.item)), nextCursor: "next-page" })}</ToastProvider></Provider>);
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(1));
    await act(async () => sent.find(request => request.method === "GET")!.resolve(503));
    expect(screen.getByText("The feed couldn't be refreshed.")).toBeTruthy();
    expect(rowFor(KEY)).toBeTruthy();
    const calls = router.refresh.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(router.refresh).toHaveBeenCalledTimes(calls + 1);
    expect(sent.filter(request => request.method === "GET")).toHaveLength(1);
  });

  it("keeps a newer acknowledgment over a refresh read issued while the write was pending", async () => {
    const store = makeStore();
    const mounted = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    const items = [...cases.rows.map(row => row.item), cases.digest.item];
    mounted.rerender(<Provider store={store}><ToastProvider>{view({ entries: entriesFor(items) })}</ToastProvider></Provider>);
    await waitFor(() => expect(sent.filter(request => request.method === "GET")).toHaveLength(1));
    const read = sent.find(request => request.method === "GET")!;
    await act(async () => sent[0].resolve(200, { likeCount: 21, isLikedByCurrentUser: true }));
    await act(async () => read.resolve(200, { items, computedAt: NOW.toISOString() }));
    expect(heart().textContent).toBe("21");
    expect(heart().getAttribute("aria-pressed")).toBe("true");
  });

  it("likes a digest through its own endpoint", async () => {
    mount(makeStore(), view());
    const like = [...rowFor("digest:dg-six").querySelectorAll<HTMLButtonElement>("button")].find(CONTROL.like)!;
    fireEvent.click(like);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: "PUT", url: "https://api.test/digests/dg-six/like", auth: "Bearer token-a" });
    await act(async () => sent[0].resolve(200, { likeCount: 4, isLikedByCurrentUser: true }));
    expect(like.getAttribute("aria-pressed")).toBe("true");
    expect(like.textContent).toBe("4");
  });

  it("clears scope-local optimism and rejects a held reply after For you → Following → For you", async () => {
    const store = makeStore();
    const mounted = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    const enter = (scope: FeedScope) => mounted.rerender(<Provider store={store}><ToastProvider>{view({ scope })}</ToastProvider></Provider>);
    enter(FeedScope.Following);
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().disabled).toBe(true);
    fireEvent.click(heart());
    expect(sent).toHaveLength(1);
    enter(FeedScope.ForYou);
    await act(async () => sent[0].resolve(500));
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().disabled).toBe(false);
    expect(screen.queryByText("Couldn't update that like.")).toBeNull();
  });

  it("never sends A's write with B's credentials", async () => {
    let release!: () => void;
    sessionGate = new Promise((resolve) => (release = resolve));
    mount(makeStore(), view());
    fireEvent.click(heart());
    session = { user: { id: "reader-b" }, access_token: "token-b" };
    await act(async () => release());
    await act(async () => undefined);
    expect(sent).toHaveLength(0);
  });

  it("drops a completion that lands after A → B and after A → B → A, without a toast", async () => {
    const store = makeStore();
    const a = mount(store, view());
    fireEvent.click(heart());
    await waitFor(() => expect(sent).toHaveLength(1));
    const rerender = (viewerId: string) =>
      a.rerender(
        <Provider store={store}>
          <ToastProvider>{view({ viewerId })}</ToastProvider>
        </Provider>
      );

    rerender("reader-b");
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().disabled).toBe(false);
    rerender("reader-a");
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().textContent).toBe("14");

    await act(async () => sent[0].resolve(500));
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(heart().textContent).toBe("14");
    expect(screen.queryByText("Couldn't update that like.")).toBeNull();
  });
});

describe("Save and Share", () => {
  it("reshares as the captured owner and copies only an existing public link", async () => {
    mount(makeStore(), view());
    const row = within(rowFor("bookmark:followed-single"));
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: "POST", url: "https://api.test/bookmarks/followed-single/reshare", auth: "Bearer token-a" });

    fireEvent.click(row.getByRole("button", { name: /^Share on / }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1));
    expect((navigator.clipboard.writeText as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatch(/\/s\/bakery01$/);
    expect(sent).toHaveLength(1);
  });
});

it("refills exactly once after the last feedback acknowledgement through real client transport", async () => {
  const last = ALL_ROWS.find(entry => entry.kind === "bookmark" && !entry.processing)!;
  mount(makeStore(), view({ entries: [last] }));
  const trigger = screen.getByRole("button", { name: `More actions for ${last.title}` });
  act(() => { domEvent.keyDown(trigger, { key: "Enter" }); });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Not interested" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].method).toBe("POST");
  expect(screen.queryByText("You're caught up for now.")).toBeNull();
  await act(async () => sent[0].resolve(200, { success: true }));
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1].method).toBe("GET");
  expect(sent[1].url).not.toContain("cursor=");
  await act(async () => sent[1].resolve(200, { items: [], computedAt: NOW.toISOString() }));
  await screen.findByText("You're caught up for now.");
  expect(sent).toHaveLength(2);
  expect(screen.getByRole("textbox", { name: "Link to save" })).toBeTruthy();
});
it.each([false, true])("settles independent feedback before refill and restores an earlier failed row, failure=%s", async failure => {
  const rows = ALL_ROWS.filter(entry => entry.kind === "bookmark" && !entry.processing).slice(0, 2);
  const store = makeStore();
  const rendered = mount(store, view({ entries: rows }));
  for (const row of rows) {
    const trigger = screen.getByRole("button", { name: `More actions for ${row.title}` });
    act(() => { domEvent.keyDown(trigger, { key: "Enter" }); });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Not interested" }));
  }
  await waitFor(() => expect(sent).toHaveLength(2));
  await act(async () => sent[1].resolve(200, { success: true }));
  expect(sent).toHaveLength(2);
  rendered.rerender(<Provider store={store}><ToastProvider>{view({ entries: [] })}</ToastProvider></Provider>);
  await act(async () => sent[0].resolve(failure ? 500 : 200, { success: !failure }));
  if (failure) {
    await screen.findByText(rows[0].title);
    expect(screen.queryByText(rows[1].title)).toBeNull();
    expect(sent).toHaveLength(2);
  } else {
    await waitFor(() => expect(sent).toHaveLength(3));
    await act(async () => sent[2].resolve(200, { items: [], computedAt: NOW.toISOString() }));
    await screen.findByText("You're caught up for now.");
  }
});
it("keeps active owner captures out of first-save onboarding with pending copy", async () => {
  const store = makeStore();
  const { captureStarted } = await import("@/lib/store/slices/bookmarksSlice");
  store.dispatch(captureStarted({ id: "active", ownerId: "reader-a", url: "https://pending.example/article", title: "Pending", domain: "pending.example", status: "saving" }));
  mount(store, view({ entries: [], newUser: true }));
  await screen.findByText("Your link is being prepared.");
  expect(screen.queryByText("Save your first link.")).toBeNull();
});
it("finishes recovery after replacement props invalidate a held refill payload", async () => {
  const last = ALL_ROWS.find(entry => entry.kind === "bookmark" && !entry.processing)!;
  const store = makeStore();
  const root = (entries: HomeEntry[]) => <Provider store={store}><ToastProvider>{view({ entries })}</ToastProvider></Provider>;
  const rendered = render(root([last]));
  act(() => { domEvent.keyDown(screen.getByRole("button", { name: `More actions for ${last.title}` }), { key: "Enter" }); });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Not interested" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  await act(async () => sent[0].resolve(200, { success: true }));
  await waitFor(() => expect(sent).toHaveLength(2));
  rendered.rerender(root([]));
  await act(async () => sent[1].resolve(200, { items: cases.rows.map(row => row.item) }));
  await screen.findByText("You're caught up for now.");
  expect(screen.queryByRole("status", { name: "Loading reading picks" })).toBeNull();
  expect(screen.queryByText(last.title)).toBeNull();
  expect(sent).toHaveLength(2);
});
it("filters pending feedback from new props and fences a refill after a newer action", async () => {
  const rows = ALL_ROWS.filter(entry => entry.kind === "bookmark" && !entry.processing).slice(0, 2);
  const store = makeStore();
  const root = (entries: HomeEntry[]) => <Provider store={store}><ToastProvider>{view({ entries })}</ToastProvider></Provider>;
  const rendered = render(root([rows[0]]));
  const remove = async (title: string) => {
    act(() => { domEvent.keyDown(screen.getByRole("button", { name: `More actions for ${title}` }), { key: "Enter" }); });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Not interested" }));
  };
  await remove(rows[0].title);
  rendered.rerender(root([...rows]));
  expect(screen.queryByText(rows[0].title)).toBeNull();
  await remove(rows[1].title);
  await waitFor(() => expect(sent).toHaveLength(2));
  await act(async () => { sent[0].resolve(200, { success: true }); sent[1].resolve(200, { success: true }); });
  await waitFor(() => expect(sent).toHaveLength(3));
  // A new server prop allows a third independent action while the head is held.
  const third = ALL_ROWS.find(entry => entry.kind === "bookmark" && !entry.processing && !rows.includes(entry))!;
  rendered.rerender(root([third]));
  await remove(third.title);
  await waitFor(() => expect(sent).toHaveLength(4));
  await act(async () => sent[2].resolve(200, { items: cases.rows.map(row => row.item) }));
  expect(screen.queryByText(rows[0].title)).toBeNull();
  await act(async () => sent[3].resolve(200, { success: true }));
  await waitFor(() => expect(sent).toHaveLength(5));
  await act(async () => sent[4].resolve(200, { items: [] }));
  await screen.findByText("You're caught up for now.");
});

it.skipIf(!process.env.FOR_YOU_PROOF_FILE)("opens recovered reading from Home into the actual detail renderer and persists mark-read over HTTP", async () => {
  const { readFileSync } = await import("node:fs");
  const fixture = JSON.parse(readFileSync(process.env.FOR_YOU_PROOF_FILE!, "utf8"));
  vi.stubGlobal("fetch", realFetch);
  process.env.NEXT_PUBLIC_API_URL = fixture.address + "/api/v1";
  session = { user: { id: fixture.owner }, access_token: "fictional" };
  const page = await FeedClientAPI.page({ scope: FeedScope.ForYou }, fixture.owner);
  expect(page.items?.[0].bookmark?.id).toBe(fixture.bookmarkId);
  const store = makeStore();
  mount(store, view({ viewerId: fixture.owner, entries: toHomeEntries(page.items ?? [], new Date()) }));
  const link = screen.getByRole("link", { name: "Recovered renderer reading" });
  expect(link.getAttribute("href")).toContain(fixture.bookmarkId);
  link.addEventListener("click", event => event.preventDefault(), { once: true });
  fireEvent.click(link);
  // The route composition loads its actual owner detail contract and component.
  const { BookmarksApi, Configuration } = await import("@cosmic-dolphin/api-client");
  const bookmark = await new BookmarksApi(new Configuration({ basePath: fixture.address + "/api/v1" })).bookmarksFindById({ id: fixture.bookmarkId });
  const { toDetailModel } = await import("@/components/bookmark/detail/detail-data");
  const { BookmarkDetail } = await import("@/components/bookmark/detail/bookmark-detail");
  cleanup();
  render(<ToastProvider><BookmarkDetail model={toDetailModel(bookmark, { mode: "owner" })} /></ToastProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Mark as read" }));
  await screen.findByRole("button", { name: "Mark as unread" });
  await waitFor(async () => {
    const persisted = await (await realFetch(fixture.address + "/proof")).json();
    expect(persisted.read_at).toBeTruthy();
  });
});
