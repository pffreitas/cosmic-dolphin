import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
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
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@/lib/api", () => ({ BookmarksAPI: { list: jest.fn(), markRead: jest.fn(), markUnread: jest.fn() } }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { archive: jest.fn() } }));

const saved = { id: "one", userId: "reader", title: "Tide tables", sourceUrl: "https://tides.example/one", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", processingStatus: "completed", isArchived: false };
const reach = () => homeRemovals.of("reader").get("one")?.reach;
const choose = async (action: string) => {
  fireEvent.press(await screen.findByLabelText("Actions for Tide tables"));
  await act(async () => { fireEvent.press(await screen.findByRole("button", { name: action })); });
};
beforeEach(() => {
  homeRemovals.clear();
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
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  jest.mocked(MobileAPI.archive).mockRejectedValue(new Error("offline"));
  render(<LibraryScreen />);
  await choose("Archive save");
  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  expect(reach()).toBeUndefined();
});
