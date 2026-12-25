import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import CollectionsScreen from "../collections";
import ProfileScreen from "../profile";
import { Recommendation } from "@/components/Recommendation";
import { MobileAPI } from "@/lib/mobile-api";

const mockPush = jest.fn();
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "reader", email: "reader@example.com" }, signOut: jest.fn() }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/contexts/CaptureContext", () => ({ useCaptures: () => ({ invalidate: jest.fn() }) }));
jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@/lib/api", () => ({}));
jest.mock("@/lib/mobile-api", () => ({
  nativeBookmark: (value: unknown) => value,
  MobileAPI: Object.fromEntries(["collections", "counts", "createCollection", "profile", "publicSaves", "updateProfile", "saveRecommendation"].map(name => [name, jest.fn()])),
}));
const api = jest.mocked(MobileAPI);
const press = async (name: string) => act(async () => { fireEvent.press(screen.getByRole("button", { name })); });
const offline = new Error("offline");

beforeEach(() => {
  jest.clearAllMocks();
  api.collections.mockResolvedValue([{ id: "science", name: "Science" }, { id: "maths", name: "Mathematics", parentId: "science" }] as never);
  api.counts.mockResolvedValue({ all: 5, inbox: 2, archived: 1, collections: [{ collectionId: "maths", count: 3 }] } as never);
  api.profile.mockResolvedValue({ name: "Reader", handle: "reader" } as never);
  api.publicSaves.mockResolvedValue({ bookmarks: [] } as never);
});

describe("Topics", () => {
  it("names a nested topic with its parent and opens it", async () => {
    render(<CollectionsScreen />);
    await act(async () => {});
    await press("Science / Mathematics, 3");
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/(tabs)/library", params: { scope: "all", name: "Mathematics", collectionId: "maths" } });
  });

  it("says the topics could not be loaded, and tries again", async () => {
    api.collections.mockRejectedValueOnce(offline);
    render(<CollectionsScreen />);
    expect(await screen.findByText("Your topics could not be loaded.")).toBeTruthy();
    await press("Try again");
    expect(screen.getByRole("button", { name: "All saves, 5" })).toBeTruthy();
    expect(screen.queryByText("Your topics could not be loaded.")).toBeNull();
  });

  it("keeps the typed name when a topic cannot be created, and closes once it is", async () => {
    render(<CollectionsScreen />);
    await act(async () => {});
    await press("New topic");
    fireEvent.changeText(screen.getByLabelText("Topic name"), "science");
    await press("Create topic");
    expect(screen.getByText("You already have a topic called science.")).toBeTruthy();
    expect(api.createCollection).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText("Topic name"), " Cooking ");
    api.createCollection.mockRejectedValueOnce(offline);
    await press("Create topic");
    expect(screen.getByText("The topic could not be created. Try again.")).toBeTruthy();
    expect(screen.queryByText("Your topics could not be loaded.")).toBeNull();
    await press("Create topic");
    expect(api.createCollection).toHaveBeenLastCalledWith("Cooking");
    expect(screen.queryByLabelText("Topic name")).toBeNull();
  });
});

describe("Profile", () => {
  it("says the profile could not be loaded, and tries again", async () => {
    api.profile.mockRejectedValueOnce(offline);
    render(<ProfileScreen />);
    expect(await screen.findByText("Your profile could not be loaded.")).toBeTruthy();
    await press("Try again");
    expect(screen.getByText("@reader")).toBeTruthy();
  });

  it("shows a failed edit in the sheet and keeps what was typed", async () => {
    api.updateProfile.mockRejectedValueOnce(offline);
    render(<ProfileScreen />);
    await act(async () => {});
    await press("Edit profile");
    fireEvent.changeText(screen.getByLabelText("Handle"), "taken");
    await press("Save profile");
    expect(screen.getByText("Your profile could not be updated. Check the name and handle, then try again.")).toBeTruthy();
    expect(screen.getByLabelText("Handle").props.value).toBe("taken");
  });
});

it("says beside the link when it could not be saved", async () => {
  api.saveRecommendation.mockRejectedValueOnce(offline).mockResolvedValue({} as never);
  render(<Recommendation bookmark={{ id: "one", userId: "other", title: "Tide tables", sourceUrl: "https://tides.example" } as never} />);
  await press("Save Tide tables to Library");
  expect(screen.getByText("The link was not saved. Check your connection and try again.")).toBeTruthy();
  await press("Save Tide tables to Library");
  expect(screen.getByRole("button", { name: "Saved to Library", disabled: true })).toBeTruthy();
  expect(screen.queryByText("The link was not saved. Check your connection and try again.")).toBeNull();
});
