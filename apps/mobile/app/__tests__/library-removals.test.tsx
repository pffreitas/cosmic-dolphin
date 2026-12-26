import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import LibraryScreen from "../(tabs)/library";
import { BookmarksAPI } from "@/lib/api";
import { MobileAPI } from "@/lib/mobile-api";
import { homeRemovals } from "@/lib/home-removals";

jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "reader" } }) }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ captures: [], acknowledge: jest.fn(), revision: 0 }) }));
jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/lib/bookmark-cache", () => ({ cacheLibraryPageInBackground: jest.fn(), cacheBookmarksInBackground: jest.fn(), getCachedLibrary: jest.fn(async () => []) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), setParams: mockSetParams, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@/lib/api", () => ({ BookmarksAPI: { list: jest.fn(), markRead: jest.fn(), markUnread: jest.fn() } }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { archive: jest.fn(), collections: jest.fn(), refile: jest.fn() } }));

const mockSetParams = jest.fn();
let mockParams = {};
const saved = { id: "one", userId: "reader", title: "Tide tables", sourceUrl: "https://tides.example/one", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", processingStatus: "completed", isArchived: false };
const reach = () => homeRemovals.of("reader").get("one")?.reach;
const choose = async (action: string) => {
  fireEvent.press(await screen.findByLabelText("Actions for Tide tables"));
  const [{ options }, chosen] = menu.mock.lastCall!;
  await act(async () => chosen(options.indexOf(action)));
};
let menu: jest.SpyInstance<void, Parameters<typeof ActionSheetIOS.showActionSheetWithOptions>>;
beforeEach(() => {
  menu = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => {});
  homeRemovals.clear();
  mockParams = {};
  jest.mocked(BookmarksAPI.list).mockResolvedValue([saved] as never);
  jest.mocked(MobileAPI.archive).mockImplementation(async (_id, isArchived) => ({ ...saved, isArchived }) as never);
});

it("takes an archived save off Home, and Undo puts it back", async () => {
  render(<LibraryScreen />);
  await choose("Archive save");
  await waitFor(() => expect(reach()).toBe("everywhere"));
  await act(async () => { fireEvent.press(await screen.findByRole("button", { name: "Undo" })); });
  await waitFor(() => expect(reach()).toBeUndefined());
});

it("takes a save marked read off Home's stories only", async () => {
  jest.mocked(BookmarksAPI.markRead).mockResolvedValue({ ...saved, readAt: "2026-12-02T10:00:00Z" } as never);
  render(<LibraryScreen />);
  await choose("Mark as read");
  await waitFor(() => expect(reach()).toBe("story"));
});

it("changes nothing on Home when the write fails", async () => {
  jest.mocked(MobileAPI.archive).mockRejectedValue(new Error("offline"));
  render(<LibraryScreen />);
  await choose("Archive save");
  expect(await screen.findByText("Change was not saved. Check your connection and try again.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  expect(reach()).toBeUndefined();
});

it("moves a save, and says beside the topics when it could not", async () => {
  jest.mocked(MobileAPI.collections).mockResolvedValue([{ id: "sea", name: "Sea" }] as never);
  jest.mocked(MobileAPI.refile).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(saved as never);
  render(<LibraryScreen />);
  await choose("Move to topic…");
  expect(screen.getByRole("button", { name: "Inbox", selected: true })).toBeTruthy();
  await act(async () => { fireEvent.press(await screen.findByRole("button", { name: "Sea" })); });
  expect(screen.getByText("Change was not saved. Check your connection and try again.")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Sea" })); });
  expect(MobileAPI.refile).toHaveBeenLastCalledWith("one", "sea");
  await waitFor(() => expect(screen.queryByText("Your placement stays. Cosmic won’t move this save again.")).toBeNull());
});

it("offers every save again when a filter finds nothing", async () => {
  mockParams = { readStatus: "unread", name: "Sea", collectionId: "sea" };
  jest.mocked(BookmarksAPI.list).mockResolvedValue([] as never);
  render(<LibraryScreen />);
  expect(await screen.findByText("Nothing unread in Sea")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Save a link" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Show all" }));
  expect(mockSetParams).toHaveBeenCalledWith({ readStatus: "all" });
});

it("shows the current order on the button that changes it", async () => {
  render(<LibraryScreen />);
  fireEvent.press(screen.getByRole("button", { name: "Newest first" }));
  const [{ options, message }, chosen] = menu.mock.lastCall!;
  expect(message).toBe("Now newest first");
  await act(async () => chosen(options.indexOf("Oldest first")));
  expect(screen.getByRole("button", { name: "Oldest first" })).toBeTruthy();
  expect(BookmarksAPI.list).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "oldest" }));
});
