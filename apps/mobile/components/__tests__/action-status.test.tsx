import React, { useSyncExternalStore } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { BookmarkFromJSON } from "@cosmic-dolphin/api-client";
import { BookmarkActions } from "@/lib/bookmark-actions";
import { Button } from "../ui/Button";
import { Toast } from "../ui/Toast";
import { SwipeableCard } from "../SwipeableCard";
import { TodayProgress } from "../TodayProgress";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { read: jest.fn(async () => ({})) } }));
function Status({ controller }: { controller: BookmarkActions }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  return state.toast?.undo ? <Toast message={state.toast.message} action="Undo" onAction={state.toast.undo} onClose={controller.closeToast} />
    : <Toast message={state.toast?.message} onClose={controller.closeToast} />;
}
const b = () => BookmarkFromJSON({ id: "one", userId: "reader", sourceUrl: "https://one.example", createdAt: "2026-11-11T10:00:00Z", updatedAt: "2026-11-11T10:00:00Z" });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
it("screen-reader status is announced and remains after exactly 8s with expired Undo removed", async () => {
  jest.useFakeTimers(); jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true); const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  const controller = new BookmarkActions("reader"); controller.setScreenReader(true);
  render(<Status controller={controller} />); await act(async () => {}); act(() => controller.done(b()));
  expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  expect(announce).toHaveBeenCalledWith("Marked done");
  act(() => jest.advanceTimersByTime(8000));
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  expect(screen.getByText("Marked done")).toBeTruthy();
  expect(announce).toHaveBeenCalledTimes(1);
  act(() => controller.navigationAway()); expect(screen.queryByText("Marked done")).toBeNull();
});
it("a new toast replaces retained screen-reader status without restoring expired Undo", async () => {
  jest.useFakeTimers(); jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true); const controller = new BookmarkActions("reader"); controller.setScreenReader(true);
  render(<Status controller={controller} />); await act(async () => {}); act(() => controller.done(b())); act(() => jest.advanceTimersByTime(8000));
  act(() => controller.done(b()));
  expect(screen.queryByText("Marked done")).toBeNull(); expect(screen.getByText("Marked not done")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Close message" })); expect(screen.queryByText("Marked not done")).toBeNull();
});
it("Reduce Motion has no fly-out, animated bar fill, spinner rotation or countdown", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const timing = jest.spyOn(Animated, "timing"); const loop = jest.spyOn(Animated, "loop");
  const done = jest.fn();
  const view = render(<><Button loading onPress={() => {}}>Saving</Button><SwipeableCard id="one" done={done} tonight={() => {}}><Text>Fictional card</Text></SwipeableCard><TodayProgress items={[{ position: 1, bookmark: b(), reason: "Original reason" }]} /><Toast message="Marked done" action="Undo" onAction={() => {}} onClose={() => {}} /></>);
  await act(async () => {});
  expect(view.UNSAFE_queryAllByType(ActivityIndicator).every(node => node.props.animating === false)).toBe(true);
  const card = screen.getByTestId("swipe-card-one");
  fireEvent(card, "touchStart", { nativeEvent: { pageX: 100, pageY: 100 } });
  fireEvent(card, "responderRelease", { nativeEvent: { pageX: 180, pageY: 100 } });
  expect(done).toHaveBeenCalledTimes(1); expect(timing).not.toHaveBeenCalled(); expect(loop).not.toHaveBeenCalled();
  expect(screen.queryByText(/\d+\s*(seconds|s) left/)).toBeNull();
});
