import React from "react";
import { fireEvent, waitFor } from "@testing-library/react-native";
import { Stack, useRouter } from "expo-router";
import CollectionsScreen from "../collections";
import ProfileScreen from "../profile";
import { MobileAPI } from "@/lib/mobile-api";
import LibraryScreen from "../(tabs)/library";
import { useBookmarks } from "@/hooks/useBookmarks";
import SaveScreen from "../save";
import { renderRouter, screen, testRouter } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";
import ProfileRedirect from "../(tabs)/profile";
import TabLayout from "../(tabs)/_layout";
import HomeScreen from "../(tabs)/index";
import { useHomeFeed } from "@/hooks/useHomeFeed";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";

jest.mock('@/contexts/SearchContext', () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "reader", email: "reader@example.com" }, signOut: jest.fn(async () => {}) }),
}));
jest.mock("@/contexts/PreferencesContext", () => ({
  usePreferences: () => ({
    appearance: "light",
    interests: [],
    hiddenTopics: [],
    update: jest.fn(),
  }),
}));
jest.mock("@/components/CopiedLink", () => ({ CopiedLink: () => null }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ captures: [], acknowledge: jest.fn(), drain: jest.fn(async () => {}), save: jest.fn(async () => "capture"), confirm: jest.fn(async () => {}), revision: 0 }) }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useHomeFeed", () => ({ useHomeFeed: jest.fn() }));
jest.mock("@/hooks/useBookmarks", () => ({ useBookmarks: jest.fn(() => ({ bookmarks: [], isLoading: false, refresh: jest.fn(), loadMore: jest.fn() })) }));
jest.mock("@/lib/api", () => ({ BookmarksAPI: {} }));
jest.mock("@/lib/mobile-api", () => ({
  nativeBookmark: (value: unknown) => value,
  MobileAPI: { collections: jest.fn(async () => [{ id: "topic", name: "Design" }]), counts: jest.fn(async () => ({ all: 3, inbox: 1, archived: 1, collections: [] })), profile: jest.fn(async () => ({ name: "Reader", handle: "reader" })), publicSaves: jest.fn(async () => ({ bookmarks: [] })), updateProfile: jest.fn(async () => ({ name: "New Reader", handle: "reader" })) },
}));
const bookmark = (id: string, topic: string) => ({
  id,
  title: `${topic} article`,
  sourceUrl: "https://example.com/" + id,
  userId: "reader",
  createdAt: "2026-10-01T00:00:00Z",
  updatedAt: "2026-10-01T00:00:00Z",
  cosmicTags: [topic],
});
it("changes the server feed scope through the web Home control", async () => {
  (useHomeFeed as jest.Mock).mockImplementation(() => ({ loading: false, refreshing: false, resume: [], sections: [], refresh: jest.fn(), loadMore: jest.fn(), more: false, hasMore: false, readSeq: {},
    items: [bookmark("ai", "AI"), bookmark("design", "Design")].map(bookmark => ({ type: "own_save", bookmark })) }));
  renderRouter({ index: HomeScreen });
  fireEvent.press(screen.getByRole("radio", { name: "Following" }));
  expect(useHomeFeed).toHaveBeenLastCalledWith("following", { edition: true });
  fireEvent.press(screen.getByRole("radio", { name: "For you" }));
  expect(useHomeFeed).toHaveBeenLastCalledWith("for_you", { edition: true });
});

// Router and tab primitives are real; auth/preferences/data are test boundaries.
it("uses the floating drawer to navigate and opens Save over the current Library", async () => {
  const route = renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <><Text>Home destination</Text><FloatingNavigation /></>,
    "(tabs)/capture": () => <Text>Capture destination</Text>,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => <Text>Profile destination</Text>,
    "(tabs)/explore": () => <Text>Explore destination</Text>,
    save: () => <Text>Save modal</Text>,
  }, { initialUrl: "/" });
  expect(screen.queryAllByRole("tab")).toHaveLength(0);
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "All saves" }));
  expect(await screen.findByText("Library destination")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "Save a link" }));
  expect(await screen.findByText("Save modal")).toBeTruthy();
  expect(route.getPathname()).toBe("/save");
});

it("opens profile from the Home avatar outside tabs and returns to Home", async () => {
  const route = renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": HomeScreen,
    "(tabs)/capture": () => <Text>Capture destination</Text>,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => <Text>Old profile destination</Text>,
    profile: () => <Text>Real profile destination</Text>,
  }, { initialUrl: "/" });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "reader Account menu" }));
  fireEvent.press(screen.getByRole("button", { name: "Your profile" }));
  expect(await screen.findByText("Real profile destination")).toBeTruthy();
  expect(screen.queryByLabelText(/^Home, tab,/)).toBeNull();
  expect(route.getPathname()).toBe("/profile");
});

it("redirects the old profile-tab deep link to profile outside tabs", async () => {
  renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <Text>Home destination</Text>,
    "(tabs)/capture": () => <Text>Capture destination</Text>,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": ProfileRedirect,
    "(tabs)/explore": () => null,
    profile: () => <Text>Real profile destination</Text>,
  }, { initialUrl: "/(tabs)/profile" });
  expect(await screen.findByText("Real profile destination")).toBeTruthy();
  expect(screen.queryByLabelText(/^Home, tab,/)).toBeNull();
});

it("returns to the prior Library after confirming an existing Save modal", async () => {
  const route = renderRouter({
    _layout: () => <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /><Stack.Screen name="save" options={{ presentation: "modal" }} /></Stack>,
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <Text>Home destination</Text>,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": ProfileRedirect,
    "(tabs)/explore": () => null,
    profile: () => <Text>Real profile destination</Text>,
    save: SaveScreen,
  }, { initialUrl: "/(tabs)/library" });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "Save a link" }));
  fireEvent.changeText(screen.getByLabelText("Link"), "https://example.com/reading");
  fireEvent.press(screen.getByRole("button", { name: "Save" }));
  fireEvent.press(await screen.findByRole("button", { name: "Done" }));
  await waitFor(() => expect(route.getPathname()).toBe("/library"));
  expect(screen.getByText("Library destination")).toBeTruthy();
});

it("keeps Library private and chronological with Topics and working read filters", async () => {
  renderRouter({ index: LibraryScreen, collections: () => <Text>Topics destination</Text> });
  expect(screen.getByText("Your private archive.")).toBeTruthy();
  expect(screen.getByText("Newest first")).toBeTruthy();
  fireEvent.press(screen.getByRole("tab", { name: "Unread" }));
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "library", readStatus: "unread", sort: "newest" }));
  fireEvent.press(screen.getByRole("button", { name: "Topics" }));
  expect(await screen.findByText("Topics destination")).toBeTruthy();
});

it("preserves real profile editing, settings and sign-out controls behind avatar and returns", async () => {
  renderRouter({
    "(tabs)/_layout": TabLayout, "(tabs)/index": HomeScreen,
    "(tabs)/capture": () => null, "(tabs)/library": LibraryScreen,
    "(tabs)/profile": ProfileRedirect, "(tabs)/explore": () => null,
    profile: ProfileScreen, settings: () => <Text>Settings destination</Text>,
  }, { initialUrl: "/" });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "reader Account menu" }));
  fireEvent.press(screen.getByRole("button", { name: "Your profile" }));
  expect(await screen.findByRole("button", { name: "Sign out" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Your private library" })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Edit profile" }));
  fireEvent.changeText(screen.getByLabelText("Display name"), "New Reader");
  fireEvent.press(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() => expect(MobileAPI.updateProfile).toHaveBeenCalledWith("New Reader", undefined));
  await waitFor(() => expect(screen.queryByLabelText("Display name")).toBeNull());
  expect(screen.queryByText(/Accent|Density|Layout exploration/)).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Go back" }));
  expect(await screen.findByRole("button", { name: "Open navigation" })).toBeTruthy();
});

it("uses Topics copy while preserving Inbox, Archive and the existing topic tree", async () => {
  renderRouter({ index: CollectionsScreen, "(tabs)/library": LibraryScreen });
  expect(await screen.findByText("Design")).toBeTruthy();
  expect(screen.getByRole("header", { name: "Topics" })).toBeTruthy();
  expect(screen.getByText("Inbox")).toBeTruthy();
  fireEvent.press(screen.getByText("Archive"));
  expect(await screen.findByRole("header", { name: "Archive" })).toBeTruthy();
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ scope: "archive", sort: "newest" }));
});


it('returns to Home after a cold legacy profile deep link has no previous screen', async () => {
  renderRouter({ '(tabs)/_layout': TabLayout, '(tabs)/index': HomeScreen,
    '(tabs)/library': LibraryScreen, '(tabs)/capture': () => null, '(tabs)/explore': () => null,
    '(tabs)/profile': ProfileRedirect, profile: ProfileScreen }, { initialUrl: '/(tabs)/profile' });
  expect(await screen.findByRole('button', { name: 'Sign out' })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
  expect(await screen.findByRole('button', { name: 'Open navigation' })).toBeTruthy();
});


it("opens web Read later as an unread Library query", async () => {
  const route = renderRouter({ index: HomeScreen, library: LibraryScreen });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "Read later" }));
  await waitFor(() => expect(route.getPathname()).toBe("/library"));
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ readStatus: "unread", scope: "all" }));
  expect(route.getSearchParams()).toEqual(expect.objectContaining({ readStatus: "unread" }));
  fireEvent.press(screen.getByRole("tab", { name: "All" }));
  expect(route.getSearchParams()).toEqual(expect.objectContaining({ readStatus: "all" }));
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ readStatus: "all" }));
});

it.each(["inbox", "archive"])("opens %s through its server scope", async (scope) => {
  const route = renderRouter({ index: HomeScreen, library: LibraryScreen });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: scope === "inbox" ? "Inbox" : "Archive" }));
  await waitFor(() => expect(route.getPathname()).toBe("/library"));
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ scope }));
});


it("falls back to All for an unknown read-status deep link", () => {
  renderRouter({ library: LibraryScreen }, { initialUrl: "/library?readStatus=unknown" });
  expect(useBookmarks).toHaveBeenLastCalledWith(expect.objectContaining({ readStatus: "all" }));
});

it("hides the floating Home control on Home", () => {
  renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <><Text>Home destination</Text><FloatingNavigation /></>,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => null,
    "(tabs)/explore": () => null,
  }, { initialUrl: "/" });
  expect(screen.getByRole("button", { name: "Open navigation" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Go to Home" })).toBeNull();
});

it("returns to Home from the floating control on a tab", async () => {
  const route = renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <><Text>Home destination</Text><FloatingNavigation /></>,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => null,
    "(tabs)/explore": () => null,
  }, { initialUrl: "/(tabs)/library" });
  expect(screen.getByRole("button", { name: "Go to Home" })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Go to Home" }));
  expect(await screen.findByText("Home destination")).toBeTruthy();
  expect(route.getPathname()).toBe("/");
});

it("clears pushed screens when the floating Home control is pressed", async () => {
  const HomeStub = () => {
    const router = useRouter();
    return (
      <>
        <Text>Home destination</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Open detail" onPress={() => router.push("/detail" as never)}><Text>Open detail</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Simulate back" onPress={() => { if (router.canGoBack()) router.back(); }}><Text>Back</Text></Pressable>
        <FloatingNavigation />
      </>
    );
  };
  const DetailStub = () => {
    const router = useRouter();
    return (
      <>
        <Text>Detail destination</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Simulate back" onPress={() => { if (router.canGoBack()) router.back(); }}><Text>Back</Text></Pressable>
        <FloatingNavigation homeActive={false} />
      </>
    );
  };
  const route = renderRouter({
    _layout: () => <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /><Stack.Screen name="detail" /></Stack>,
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": HomeStub,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => null,
    "(tabs)/explore": () => null,
    detail: DetailStub,
  }, { initialUrl: "/" });
  fireEvent.press(screen.getByRole("button", { name: "Open detail" }));
  expect(await screen.findByText("Detail destination")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Go to Home" }));
  expect(await screen.findByText("Home destination")).toBeTruthy();
  expect(route.getPathname()).toBe("/");
  fireEvent.press(screen.getByRole("button", { name: "Simulate back" }));
  await waitFor(() => expect(screen.queryByText("Detail destination")).toBeNull());
});

it("clears pushed screens when the drawer's Home destination is used", async () => {
  const HomeStub = () => {
    const router = useRouter();
    return (
      <>
        <Text>Home destination</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Open detail" onPress={() => router.push("/detail" as never)}><Text>Open detail</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Simulate back" onPress={() => { if (router.canGoBack()) router.back(); }}><Text>Back</Text></Pressable>
        <FloatingNavigation />
      </>
    );
  };
  const DetailStub = () => (
    <>
      <Text>Detail destination</Text>
      <FloatingNavigation homeActive={false} />
    </>
  );
  const route = renderRouter({
    _layout: () => <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /><Stack.Screen name="detail" /></Stack>,
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": HomeStub,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => null,
    "(tabs)/explore": () => null,
    detail: DetailStub,
  }, { initialUrl: "/" });
  fireEvent.press(screen.getByRole("button", { name: "Open detail" }));
  expect(await screen.findByText("Detail destination")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "Home" }));
  expect(await screen.findByText("Home destination")).toBeTruthy();
  expect(route.getPathname()).toBe("/");
  expect(testRouter.canGoBack()).toBe(false);
  fireEvent.press(screen.getByRole("button", { name: "Simulate back" }));
  await waitFor(() => expect(screen.queryByText("Detail destination")).toBeNull());
});

it("lands on Home from the drawer's Home destination", async () => {
  const route = renderRouter({
    "(tabs)/_layout": TabLayout,
    "(tabs)/index": () => <><Text>Home destination</Text><FloatingNavigation /></>,
    "(tabs)/capture": () => null,
    "(tabs)/library": () => <Text>Library destination</Text>,
    "(tabs)/profile": () => null,
    "(tabs)/explore": () => null,
  }, { initialUrl: "/(tabs)/library" });
  fireEvent.press(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.press(screen.getByRole("button", { name: "Home" }));
  expect(await screen.findByText("Home destination")).toBeTruthy();
  expect(route.getPathname()).toBe("/");
});
