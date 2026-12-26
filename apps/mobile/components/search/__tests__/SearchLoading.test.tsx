import React from "react";
import { act, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { colors as mockColors } from "@/constants/theme";
import { SearchLoading } from "../SearchLoading";

let mockScheme: "light" | "dark" = "light";

jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors[mockScheme], scheme: mockScheme }),
}));
jest.mock("@/contexts/SearchContext", () => ({}));

beforeEach(() => {
  mockScheme = "light";
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it("announces the search as progress and moves one light across the placeholders", () => {
  const view = render(<SearchLoading reducedMotion={false} />);
  const progress = view.getByLabelText("Finding your saves…");
  expect(progress.props.accessibilityRole).toBe("progressbar");
  expect(progress.props.accessibilityLiveRegion).toBe("polite");
  expect(view.getByTestId("search-loading-light")).toBeTruthy();
  expect(view.queryByText("Finding your saves…")).toBeNull();
});

it("says so when a search takes a while", () => {
  const view = render(<SearchLoading reducedMotion={false} />);
  act(() => jest.advanceTimersByTime(2900));
  expect(view.queryByText("Still looking through your saves")).toBeNull();
  act(() => jest.advanceTimersByTime(200));
  const note = view.getByText("Still looking through your saves");
  expect(StyleSheet.flatten(note.props.style).color).toBe(
    mockColors.light.fgTertiary,
  );
  expect(view.getByLabelText("Still looking through your saves")).toBeTruthy();
});

it("stays still with Reduce Motion, in dark colours", () => {
  mockScheme = "dark";
  const view = render(<SearchLoading reducedMotion />);
  expect(view.getByLabelText("Finding your saves…")).toBeTruthy();
  expect(view.queryByTestId("search-loading-light")).toBeNull();
  expect(JSON.stringify(view.toJSON())).toContain(mockColors.dark.bgInset);
});

it("shows one quiet placeholder while more matches load", () => {
  const view = render(<SearchLoading more reducedMotion={false} />);
  expect(view.getByLabelText("Loading more matches…")).toBeTruthy();
  act(() => jest.advanceTimersByTime(5000));
  expect(view.queryByText("Still looking through your saves")).toBeNull();
});
