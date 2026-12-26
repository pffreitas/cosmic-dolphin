import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import SettingsScreen from "../settings";
import { PreferencesProvider } from "@/contexts/PreferencesContext";

let mockAuth: Record<string, unknown>;
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }), useFocusEffect: jest.fn() }));

const KEY = "cosmic:preferences:reader";
const stored = async () => JSON.parse((await AsyncStorage.getItem(KEY)) ?? "{}");
const signOut = jest.fn();
const open = async () => {
  render(<PreferencesProvider><SettingsScreen /></PreferencesProvider>);
  await act(async () => {});
};
const press = async (role: "button" | "radio", name: string | RegExp) => act(async () => { fireEvent.press(screen.getByRole(role, { name })); });

beforeEach(async () => {
  await AsyncStorage.clear();
  signOut.mockClear();
  mockAuth = { user: { id: "reader" }, signOut };
});

it("keeps the chosen appearance and reading size on this device", async () => {
  await open();
  await press("radio", "Dark");
  await press("radio", "Larger");
  expect(screen.getByRole("radio", { name: "Dark", checked: true })).toBeTruthy();
  expect(await stored()).toMatchObject({ appearance: "dark", readingSize: "larger" });
});

it("restores hidden topics, says so, and can hide them again", async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ hiddenTopics: ["AI", "Design"] }));
  await open();
  await press("button", "Restore hidden Home topics, 2 hidden");
  expect(screen.getByText("Hidden topics restored")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Restore hidden Home topics, None hidden", disabled: true })).toBeTruthy();
  await press("button", "Undo");
  expect(await stored()).toMatchObject({ hiddenTopics: ["AI", "Design"] });
  expect(screen.queryByText("Hidden topics restored")).toBeNull();
});

it("shows sign out at work, and offers it again after a failure", async () => {
  mockAuth = { user: { id: "reader" }, signOut, signOutBusy: true };
  await open();
  expect(screen.getByRole("button", { name: "Finishing sign out…", busy: true })).toBeTruthy();
  screen.unmount();
  mockAuth = { user: { id: "reader" }, signOut, signOutError: "Connect to finish signing out" };
  await open();
  expect(screen.getByText("Connect to finish signing out")).toBeTruthy();
  await press("button", "Try again");
  expect(signOut).toHaveBeenCalledTimes(1);
});
