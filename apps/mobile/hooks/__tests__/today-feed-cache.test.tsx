import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useHomeFeed } from "../useHomeFeed";
import { MobileAPI } from "@/lib/mobile-api";

let mockUserId = "reader-a";
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock("expo-router", () => ({ useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { feed: jest.fn(), sections: jest.fn(), resume: jest.fn(), counts: jest.fn() } }));

it("discards an old account's delayed disk read when the new account loads offline", async () => {
  await AsyncStorage.clear();
  let resolveOld!: (value: string) => void;
  (AsyncStorage.getItem as jest.Mock).mockImplementation((key: string) => key === "home-feed:v1:reader-a:for_you"
    ? new Promise<string>(resolve => { resolveOld = resolve; }) : Promise.resolve(null));
  (MobileAPI.feed as jest.Mock).mockRejectedValue(new Error("offline"));
  (MobileAPI.sections as jest.Mock).mockRejectedValue(new Error("offline"));
  (MobileAPI.resume as jest.Mock).mockResolvedValue({ items: [] });
  (MobileAPI.counts as jest.Mock).mockResolvedValue({ all: 0, archived: 0 });
  const first = renderHook(() => useHomeFeed());
  await waitFor(() => expect(resolveOld).toBeDefined());
  first.unmount();
  mockUserId = "reader-b";
  const view = renderHook(() => useHomeFeed());
  await act(async () => {
    resolveOld(JSON.stringify({ userId: "reader-a", resume: [], items: [{
      type: "own_save", bookmark: { id: "private-a", userId: "reader-a", title: "Reader A private save",
        sourceUrl: "https://private.example/a", createdAt: "2026-11-11T10:00:00Z", updatedAt: "2026-11-11T10:00:00Z" },
    }] }));
  });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  expect(view.result.current.edition.pages.flat()).toEqual([]);
  expect(view.result.current.offline).toBe(false);
  expect(view.result.current.error).toMatch("could not be loaded");
  view.unmount();
});
