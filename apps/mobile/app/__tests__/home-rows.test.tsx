import React from "react";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import { FlatList, Image, RefreshControl, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { openBrowserAsync } from "expo-web-browser";
import { AuthProvider } from "@/contexts/AuthContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { CaptureProvider } from "@/contexts/CaptureContext";
import { previewBrief } from "@/components/web-home/brief-preview";
import cases from "../../dev/home-row-cases.json";
import HomeScreen from "../(tabs)/index";


let mockSession: { access_token: string; user: { id: string; email: string; user_metadata: object } } | null;
let mockAuthChange: (event: string, session: unknown) => void;
jest.mock('@/contexts/SearchContext', () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/lib/supabase", () => ({ supabase: { auth: {
  getSession: jest.fn(async () => ({ data: { session: mockSession } })),
  onAuthStateChange: jest.fn(callback => { mockAuthChange = callback; return { data: { subscription: { unsubscribe: jest.fn() } } }; }),
} } }));
jest.mock("expo-auth-session", () => ({ makeRedirectUri: () => "cosmicdolphin:///" }));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn(), openBrowserAsync: jest.fn(async () => ({ type: "opened" })) }));
jest.mock("@/components/CopiedLink", () => ({ CopiedLink: () => null }));
jest.mock("@/lib/share-key-client", () => ({ shareKeys: { activate: jest.fn(), ensure: jest.fn(async () => {}) } }));

const session = (id: string) => ({ access_token: `token-${id}`, user: { id, email: `${id}@example.invalid`, user_metadata: {} } });
const json = (status: number, value?: unknown) => new Response(value === undefined ? null : JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

interface Sent { method: string; url: string; auth?: string; resolve: (response: Response) => void }
let sent: Sent[];
let feedItems: () => unknown[];
let holdWrites: boolean;
let nextCursor: string | undefined;
let heldFeeds: { response: Response; resolve: (response: Response) => void }[];
let holdFeed: boolean;

const originalFetch = global.fetch;
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  jest.useFakeTimers({ now: Date.parse(cases.now), doNotFake: ["nextTick", "queueMicrotask", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "hrtime", "performance"] });
  mockSession = session("reader");
  sent = []; holdWrites = false; nextCursor = undefined; heldFeeds = []; holdFeed = false;
  feedItems = () => [];
  jest.mocked(openBrowserAsync).mockClear();
  global.fetch = Object.assign(jest.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
    if (url.includes("/feed/sections")) return Promise.resolve(json(200, { sections: [] }));
    if (url.includes("/bookmarks/feed")) {
      const response = json(200, { items: feedItems(), nextCursor, computedAt: cases.now });
      return holdFeed ? new Promise<Response>(resolve => heldFeeds.push({ response, resolve })) : Promise.resolve(response);
    }
    if (url.includes("/continue-reading")) return Promise.resolve(json(200, { items: [] }));
    if (url.includes("/bookmarks/counts")) return Promise.resolve(json(200, { all: 9, unread: 9, archived: 0, inbox: 0, collections: [] }));
    if (url.includes("/collections")) return Promise.resolve(json(200, { collections: [] }));
    return new Promise<Response>(resolve => {
      const request = { method, url, auth, resolve };
      sent.push(request);
      if (!holdWrites) resolve(json(404, { error: "not in this fixture" }));
    });
  }), { preconnect: originalFetch.preconnect });
});
afterEach(() => { global.fetch = originalFetch; jest.useRealTimers(); });

function Layout() {
  return <AuthProvider><PreferencesProvider><CaptureProvider><Stack screenOptions={{ headerShown: false }} /></CaptureProvider></PreferencesProvider></AuthProvider>;
}
async function home(items: unknown[]) {
  feedItems = () => items;
  const route = renderRouter({ _layout: Layout, index: HomeScreen, "bookmark/[id]": () => <Text>Bookmark destination</Text>, topic: () => <Text>Topic destination</Text> });
  jest.setSystemTime(Date.parse(cases.now));
  await act(async () => {});
  return route;
}
const card = (id: string) => screen.getByTestId(`feed-card-${id}`);
const CONTROL: Record<string, (label: string) => boolean> = {
  expand: label => /^(Brief|Description|Less): /.test(label),
  like: label => label.startsWith("Like on ") || label === "Likes unavailable",
  comment: label => label.startsWith("Comments on "),
  save: label => label === "Save" || label === "Saved",
  share: label => label.startsWith("Share on "),
  more: label => label.startsWith("More actions for "),
};
function controlsOf(id: string) {
  return within(card(id)).getAllByRole("button").flatMap(button => {
    const name = Object.keys(CONTROL).find(key => CONTROL[key](button.props.accessibilityLabel ?? ""));
    return name ? [name] : [];
  });
}
function textOf(node: { props: { children?: unknown } }): string {
  const children = node.props.children;
  const flat = (value: unknown): string => Array.isArray(value) ? value.map(flat).join("") : typeof value === "string" || typeof value === "number" ? String(value) : value && typeof value === "object" && "props" in value ? flat((value as { props: { children?: unknown } }).props.children) : "";
  return flat(children);
}

describe("the first-sentence rule on native", () => {
  it.each(cases.sentences)("$name", ({ text, first, more }) => {
    expect(previewBrief(text)).toEqual({ full: text.trim(), first, more });
  });
});

describe("every Home row case", () => {
  it.each(cases.rows)("$name", async ({ item, expect: want }) => {
    const route = await home([item]);
    const id = item.bookmark!.id;
    await screen.findByTestId(`feed-card-${id}`);
    const row = within(card(id));

    const texts = row.UNSAFE_getAllByType(Text).map(textOf);
    const sourceAt = texts.indexOf(want.source);
    const headlineAt = texts.indexOf(want.headline);
    expect(sourceAt).toBeGreaterThanOrEqual(0);
    expect(headlineAt).toBeGreaterThan(sourceAt);
    expect(texts.filter(text => text === want.age)).toHaveLength(1);
    expect(texts.filter(text => text === want.source)).toHaveLength(1);
    if (want.sourceUrl) expect(row.getByRole("link", { name: `Open original source: ${want.source}` })).toBeTruthy();
    else expect(row.queryByRole("link", { name: /^Open original source/ })).toBeNull();

    if (want.text.kind === "cosmic") expect(texts.indexOf(want.text.shown!)).toBeGreaterThan(headlineAt);
    if (want.text.kind === "publisher") expect(texts.indexOf(`${want.text.label} · ${want.text.shown}`)).toBeGreaterThan(headlineAt);
    if (want.text.kind === "failed") {
      expect(texts.some(text => text.startsWith("Cosmic couldn't read this page."))).toBe(true);
      expect(row.getByRole("button", { name: "Open original" })).toBeTruthy();
    }
    if (want.text.kind === "private") expect(texts).toContain("Private link. Cosmic couldn't read this page. Your title is shown.");
    for (const text of want.absent ?? []) expect(texts.join(" ")).not.toContain(text);
    if (want.attribution) expect(row.getByRole("link", { name: want.attribution })).toBeTruthy();

    expect(controlsOf(id)).toEqual(want.controls);
    if (want.like.known === false) expect(row.getByRole("button", { name: "Likes unavailable" }).props.accessibilityState.disabled).toBe(true);
    else if (want.controls.includes("like")) {
      const heart = row.getByRole("button", { name: `Like on ${want.headline}` });
      expect(heart.props.accessibilityState.selected).toBe(want.like.liked);
      if (want.like.count) expect(within(heart).getByText(String(want.like.count))).toBeTruthy();
    }

    expect(row.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    for (const removed of ["you saved this", "Why this appeared", "In your library", "min read", "urbanism", "More for you"]) expect(texts.join(" ")).not.toContain(removed);

    fireEvent.press(row.getByText(want.headline));
    if (want.opens === "unavailable") {
      expect(route.getPathname()).toBe("/");
    } else {
      await screen.findByText("Bookmark destination");
      expect(route.getPathname()).toBe(`/bookmark/${id}`);
      if (want.opens === "public") expect(route.getSearchParams()).toMatchObject({ slug: want.slug });
      else expect(route.getSearchParams().slug).toBeUndefined();
    }
  });

  it("keeps the complete compact row hierarchy in every scope", async () => {
    await home([cases.rows[0].item, cases.rows[1].item]);
    for (const scope of ["For you", "Following", "Unread"]) {
      if (scope !== "For you") fireEvent.press(screen.getByRole("radio", { name: scope }));
      await screen.findByTestId("feed-card-own-multi");
      expect(controlsOf("own-multi")).toEqual(cases.rows[0].expect.controls);
      expect(controlsOf("followed-single")).toEqual(cases.rows[1].expect.controls);
      expect(within(card("own-multi")).getByText(cases.rows[0].expect.headline)).toBeTruthy();
    }
  });

  it("shows one list, the first finished bookmark first and the digest in place", async () => {
    await home(cases.order.items);
    await screen.findByText("Bookmark B");
    const data = screen.UNSAFE_getByType(FlatList).props.data as { bookmark?: { id: string }; digest?: { id: string } }[];
    expect(data.map(item => item.bookmark ? `bookmark:${item.bookmark.id}` : `digest:${item.digest!.id}`)).toEqual(cases.order.expect);
    expect(screen.queryByText("More for you")).toBeNull();
  });

  it("keeps a digest's text, key points, every source in order, its reading target and only Like", async () => {
    const route = await home([cases.digest.item]);
    const digest = within(await screen.findByTestId("feed-digest-dg-six"));
    expect(digest.getByText(cases.digest.expect.summary)).toBeTruthy();
    const texts = digest.UNSAFE_getAllByType(Text).map(textOf);
    for (const point of cases.digest.expect.keyPoints) expect(texts).toContain(point);
    expect(digest.getAllByRole("link").map(link => link.props.accessibilityLabel)).toEqual([1, 2, 3, 4, 5, 6].map(n => `Open digest source: Source title ${n}`));
    expect(digest.getAllByRole("button").map(button => button.props.accessibilityLabel)).toEqual([`Open digest: ${cases.digest.expect.heading}`, `Like on ${cases.digest.expect.heading}`]);
    expect(texts.join(" ")).not.toContain("more");
    fireEvent.press(digest.getByRole("button", { name: `Open digest: ${cases.digest.expect.heading}` }));
    await screen.findByText("Topic destination");
    expect(route.getPathname()).toBe("/topic");
    expect(route.getSearchParams()).toMatchObject({ id: "digest:dg-six" });
  });

  it("opens the original source in the browser without a read write or navigation", async () => {
    const route = await home([cases.rows[0].item]);
    await screen.findByTestId("feed-card-own-multi");
    fireEvent.press(within(card("own-multi")).getByRole("link", { name: "Open original source: own-multi.example" }));
    expect(openBrowserAsync).toHaveBeenCalledWith("https://own-multi.example/articles/own-multi");
    expect(sent).toHaveLength(0);
    expect(route.getPathname()).toBe("/");
  });
});

describe("generated copy and heroes", () => {
  const [own, followed] = [cases.rows[0].item, cases.rows[1].item];
  const lead = { headline: "Shoppers stayed when the cars left", opener: "Eleven of fourteen streets sold more after closing to traffic." };
  const image = "https://own-multi.example/hero.jpg";
  const texts = (id: string) => within(card(id)).UNSAFE_getAllByType(Text).map(textOf);

  it("shows the pair, and Brief swaps the opener for the whole original text", async () => {
    await home([{ ...own, lead }]);
    const story = within(await screen.findByTestId("feed-card-own-multi"));
    expect(story.getByRole("button", { name: `Open ${lead.headline}` })).toBeTruthy();
    expect(texts("own-multi")).toContain(lead.opener);
    expect(texts("own-multi")).not.toContain(own.bookmark!.title);
    fireEvent.press(story.getByRole("button", { name: `Brief: ${lead.headline}` }));
    expect(texts("own-multi")).toContain(own.bookmark!.cosmicBriefSummary);
    expect(texts("own-multi")).not.toContain(lead.opener);
    fireEvent.press(story.getByRole("button", { name: `Less: ${lead.headline}` }));
    expect(texts("own-multi")).toContain(lead.opener);
  });

  it("offers the original of a one-sentence brief when the opener replaced it, and names a page description", async () => {
    const publisher = cases.rows.find(row => row.item.bookmark!.id === "publisher")!.item;
    await home([{ ...followed, lead }, { ...publisher, lead: { ...lead, headline: "Maps mislead on purpose" } }]);
    fireEvent.press(await screen.findByRole("button", { name: `Brief: ${lead.headline}` }));
    expect(texts("followed-single")).toContain(followed.bookmark!.cosmicBriefSummary);
    expect(texts("publisher").join(" ")).not.toContain("Page description");
    fireEvent.press(screen.getByRole("button", { name: "Description: Maps mislead on purpose" }));
    expect(texts("publisher")).toContain("Page description");
  });

  it("keeps a followed card's attribution, actions and source link under generated copy", async () => {
    await home([{ ...followed, lead, bookmark: { ...followed.bookmark, metadata: { openGraph: { site_name: "The Daily Loaf" } } } }]);
    const story = within(await screen.findByTestId("feed-card-followed-single"));
    expect(story.getByRole("link", { name: "Maya Okafor shared" })).toBeTruthy();
    expect(controlsOf("followed-single")).toEqual(["expand", "like", "comment", "save", "share", "more"]);
    fireEvent.press(story.getByRole("link", { name: "Open original source: The Daily Loaf" }));
    expect(openBrowserAsync).toHaveBeenCalledWith(followed.bookmark!.sourceUrl);
  });

  it("shows the server's hero, and a failed one leaves a text story", async () => {
    await home([{ ...own, lead, image }]);
    const hero = (await screen.findByTestId("home-hero", { includeHiddenElements: true }));
    expect(hero.props.source).toEqual({ uri: image });
    fireEvent(hero, "error");
    expect(screen.queryByTestId("home-hero", { includeHiddenElements: true })).toBeNull();
    expect(texts("own-multi")).toContain(lead.opener);
  });
});

describe("Expand on native", () => {
  const ID = "own-multi";
  const FULL = cases.rows[0].expect.text.full!;
  const FIRST = cases.rows[0].expect.text.shown;
  const shown = () => within(card(ID)).UNSAFE_getAllByType(Text).map(textOf).find(text => text === FULL || text === FIRST);
  const expand = () => fireEvent.press(within(card(ID)).getByRole("button", { name: /^(Brief|Less): / }));

  it("reveals the rest in place with no request or disk write, and survives refresh, paging and open-return", async () => {
    nextCursor = "next-page";
    const route = await home([cases.rows[0].item, cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith("home-feed:v1:reader:for_you", expect.any(String)));
    const writes = jest.spyOn(AsyncStorage, "setItem").mockClear();
    const calls = jest.mocked(global.fetch).mock.calls.length;
    expect(shown()).toBe(FIRST);
    expand();
    expect(shown()).toBe(FULL);
    expect(within(card(ID)).getByRole("button", { name: /^Less: / }).props.accessibilityState.expanded).toBe(true);
    expect(jest.mocked(global.fetch).mock.calls.length).toBe(calls);
    expect(writes).not.toHaveBeenCalled();
    expect(route.getPathname()).toBe("/");

    await act(async () => { fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh"); });
    await waitFor(() => expect(jest.mocked(global.fetch).mock.calls.length).toBeGreaterThan(calls));
    expect(shown()).toBe(FULL);

    feedItems = () => [cases.rows[0].item, cases.rows[2].item];
    nextCursor = undefined;
    await act(async () => { fireEvent(screen.UNSAFE_getByType(FlatList), "endReached"); });
    await screen.findByTestId("feed-card-reshared");
    expect(shown()).toBe(FULL);

    fireEvent.press(within(card(ID)).getByText(cases.rows[0].expect.headline));
    await screen.findByText("Bookmark destination");
    await act(async () => { router.back(); });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FULL);
    writes.mockRestore();
  });

  it("clears on a scope change and stays cleared on return", async () => {
    await home([cases.rows[0].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    expand();
    fireEvent.press(screen.getByRole("radio", { name: "Following" }));
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FIRST);
    expand();
    fireEvent.press(screen.getByRole("radio", { name: "For you" }));
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FIRST);
  });

  it("retains expansion when the same owner refreshes their token", async () => {
    await home([cases.rows[0].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    expand();
    await act(async () => { mockSession = { ...session("reader"), access_token: "refreshed-token-reader" }; mockAuthChange("TOKEN_REFRESHED", mockSession); });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FULL);
  });

  it("clears even when A → B → A auth callbacks are batched into one render", async () => {
    await home([cases.rows[0].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    expand();
    await act(async () => {
      mockSession = session("other"); mockAuthChange("SIGNED_IN", mockSession);
      mockSession = session("reader"); mockAuthChange("SIGNED_IN", mockSession);
    });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FIRST);
  });

  it("clears on an account change, including A → B → A", async () => {
    await home([cases.rows[0].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    expand();
    await act(async () => { mockSession = session("other"); mockAuthChange("SIGNED_IN", mockSession); });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FIRST);
    expand();
    await act(async () => { mockSession = session("reader"); mockAuthChange("SIGNED_IN", mockSession); });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(shown()).toBe(FIRST);
  });
});

describe("hearts on native", () => {
  const ID = "followed-single";
  const heart = () => within(card(ID)).getByRole("button", { name: "Like on The quiet return of the neighbourhood bakery" });
  const likes = () => sent.filter(request => request.url.includes(`/bookmarks/${ID}/like`));

  it("starts from viewer truth, holds one write, reconciles, and an older read cannot overwrite it", async () => {
    holdWrites = true;
    const item = cases.rows[1].item;
    await home([item]);
    await screen.findByTestId(`feed-card-${ID}`);
    expect(heart().props.accessibilityState.selected).toBe(false);
    fireEvent.press(heart());
    expect(heart().props.accessibilityState).toMatchObject({ selected: true, disabled: true });
    expect(within(heart()).getByText("15")).toBeTruthy();
    fireEvent.press(heart());
    await waitFor(() => expect(likes()).toHaveLength(1));
    expect(likes()[0]).toMatchObject({ method: "PUT", auth: "Bearer token-reader" });

    await act(async () => { fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh"); });
    expect(heart().props.accessibilityState).toMatchObject({ selected: true, disabled: true });
    await act(async () => likes()[0].resolve(json(200, { likeCount: 21, isLikedByCurrentUser: true })));
    expect(heart().props.accessibilityState).toMatchObject({ selected: true, disabled: false });
    expect(within(heart()).getByText("21")).toBeTruthy();

    feedItems = () => [{ ...item, bookmark: { ...item.bookmark, likeCount: 12, isLikedByCurrentUser: false } }];
    await act(async () => { fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh"); });
    await waitFor(() => expect(within(heart()).getByText("12")).toBeTruthy());
    expect(heart().props.accessibilityState.selected).toBe(false);
    expect(likes()).toHaveLength(1);
  });

  it.each([true, false])("fences a held older feed across Like completion, success=%s", async success => {
    holdWrites = true;
    await home([cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    fireEvent.press(heart());
    await waitFor(() => expect(likes()).toHaveLength(1));
    holdFeed = true;
    feedItems = () => [{ ...cases.rows[1].item, bookmark: { ...cases.rows[1].item.bookmark, likeCount: 99, isLikedByCurrentUser: false } }];
    fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh");
    await waitFor(() => expect(heldFeeds).toHaveLength(1));
    await act(async () => likes()[0].resolve(success ? json(200, { likeCount: 21, isLikedByCurrentUser: true }) : json(500, { error: "rejected" })));
    await act(async () => heldFeeds[0].resolve(heldFeeds[0].response));
    expect(heart().props.accessibilityState).toMatchObject({ selected: success, disabled: false });
    expect(within(heart()).getByText(success ? "21" : "14")).toBeTruthy();
  });

  it("persists a digest Like through its own generated transport", async () => {
    holdWrites = true;
    await home([cases.digest.item]);
    const digest = within(await screen.findByTestId("feed-digest-dg-six"));
    const button = () => digest.getByRole("button", { name: `Like on ${cases.digest.expect.heading}` });
    fireEvent.press(button());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: "PUT", auth: "Bearer token-reader" });
    expect(sent[0].url).toContain("/digests/dg-six/like");
    await act(async () => sent[0].resolve(json(200, { likeCount: 8, isLikedByCurrentUser: true })));
    expect(button().props.accessibilityState.selected).toBe(true);
    expect(within(button()).getByText("8")).toBeTruthy();
  });

  it("rolls back a failed write and says so", async () => {
    await home([cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    fireEvent.press(heart());
    await screen.findByText("Couldn't update that like.");
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(within(heart()).getByText("14")).toBeTruthy();
  });


  it("clears scope-local optimism and rejects a held completion after For you → Following → For you", async () => {
    holdWrites = true;
    await home([cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    fireEvent.press(heart());
    await waitFor(() => expect(likes()).toHaveLength(1));
    fireEvent.press(screen.getByRole("radio", { name: "Following" }));
    await screen.findByTestId(`feed-card-${ID}`);
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: true });
    fireEvent.press(heart());
    expect(likes()).toHaveLength(1);
    fireEvent.press(screen.getByRole("radio", { name: "For you" }));
    await screen.findByTestId(`feed-card-${ID}`);
    await act(async () => likes()[0].resolve(json(500, { error: "late" })));
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(screen.queryByText("Couldn't update that like.")).toBeNull();
  });

  it.each([200, 500])("drops a held Like completion after batched A → B → A, status=%s", async status => {
    holdWrites = true;
    await home([cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    fireEvent.press(heart());
    await waitFor(() => expect(likes()).toHaveLength(1));
    await act(async () => {
      mockSession = session("other"); mockAuthChange("SIGNED_IN", mockSession);
      mockSession = session("reader"); mockAuthChange("SIGNED_IN", mockSession);
    });
    await screen.findByTestId(`feed-card-${ID}`);
    await act(async () => likes()[0].resolve(status === 200 ? json(200, { likeCount: 21, isLikedByCurrentUser: true }) : json(500, { error: "late" })));
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(within(heart()).getByText("14")).toBeTruthy();
    expect(screen.queryByText("Couldn't update that like.")).toBeNull();
  });

  it("never sends A's write as B, and drops A's held completion after A → B → A", async () => {
    holdWrites = true;
    await home([cases.rows[1].item]);
    await screen.findByTestId(`feed-card-${ID}`);
    fireEvent.press(heart());
    await waitFor(() => expect(likes()).toHaveLength(1));
    await act(async () => { mockSession = session("other"); mockAuthChange("SIGNED_IN", mockSession); });
    await screen.findByTestId(`feed-card-${ID}`);
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    await act(async () => { mockSession = session("reader"); mockAuthChange("SIGNED_IN", mockSession); });
    await screen.findByTestId(`feed-card-${ID}`);
    await act(async () => likes()[0].resolve(json(500, { error: "late" })));
    expect(heart().props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(screen.queryByText("Couldn't update that like.")).toBeNull();
    expect(likes()).toHaveLength(1);
    expect(likes()[0].auth).toBe("Bearer token-reader");
  });
});
