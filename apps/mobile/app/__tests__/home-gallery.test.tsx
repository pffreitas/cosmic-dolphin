import React from "react";
import { act, fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import HomeGallery from "../dev/home";

jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({ controller: { fresh: jest.fn() } }) }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({}) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));

const open = (url: string) => renderRouter({ _layout: () => <Stack screenOptions={{ headerShown: false }} />, "dev/home": HomeGallery }, { initialUrl: url });
const shelves = () => screen.queryAllByTestId(/^home-shelf-/).map(shelf => shelf.props.testID.replace("home-shelf-", ""));

it.each([
  ["populated", "How an AI found a shortcut it had never taken", ["recent_saves", "ai memory", "software engineering"]],
  ["populated", "Jump back in", ["recent_saves", "ai memory", "software engineering"]],
  ["no-progress", "Your last saves", ["recent_saves", "ai memory", "software engineering"]],
  ["saving", "Saved privately to your Library", ["recent_saves", "ai memory", "software engineering"]],
  ["capture-failed", "Couldn't save this link", ["recent_saves", "ai memory", "software engineering"]],
  ["fallback", "The Bottleneck Was Never Retrieval", ["recent_saves", "ai memory", "software engineering"]],
  ["failures", "Cosmic couldn't read this page.", ["recent_saves", "ai memory"]],
  ["few", "That's everything for now.", ["recent_saves"]],
  ["muted", "Take away the cars. What happens to the shops?", ["recent_saves", "software engineering"]],
  ["sections", "How an AI found a shortcut it had never taken", []],
  ["caught-up", "You're caught up for now.", ["recent_saves"]],
  ["first", "Save your first link.", []],
  ["first-error", /could not be loaded/, []],
  ["error", "The next reading lists could not be loaded. Try again.", ["recent_saves", "ai memory", "software engineering"]],
  ["offline", /You're offline/, ["recent_saves", "ai memory", "software engineering"]],
  ["account", "That's everything for now.", ["recent_saves"]],
  ["library", "All saves", []],
])("opens %s", async (state, text, want) => {
  open(`/dev/home?state=${state}`);
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
  expect(shelves()).toEqual(want);
});

it("opens loading with rows and no shelves", async () => {
  open("/dev/home?state=loading");
  expect(await screen.findByLabelText("Loading your feed")).toBeTruthy();
  expect(shelves()).toEqual([]);
});

it("rehearses a return: Not for me in the stand-in reader takes the story off Home", async () => {
  open("/dev/home?state=populated");
  fireEvent.press(await screen.findByRole("button", { name: "Open How an AI found a shortcut it had never taken" }));
  await act(async () => { fireEvent.press(await screen.findByRole("button", { name: "Not for me" })); });
  expect(router.canGoBack()).toBe(false);
  expect(screen.queryByText("How an AI found a shortcut it had never taken")).toBeNull();
  expect(shelves()).toEqual(["recent_saves", "ai memory", "software engineering"]);
});

it("opens a save in progress in the stand-in reader, and Not for me takes its card off Jump back in", async () => {
  open("/dev/home?state=populated");
  fireEvent.press(await screen.findByRole("button", { name: /^What’s inside a language model\?, YouTube, .*, 3 min left · 80% read$/ }));
  await act(async () => { fireEvent.press(await screen.findByRole("button", { name: "Not for me" })); });
  expect(screen.getByText("2 in progress · 3 newest")).toBeTruthy();
  expect(screen.queryByText("3 min left · 80% read")).toBeNull();
});
