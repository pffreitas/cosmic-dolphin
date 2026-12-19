import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { SearchHeader } from "../SearchHeader";
import { colors as mockColors } from "@/constants/theme";
import { globalSearchScope } from "@/lib/search-history";

const mockController = {
  draft: jest.fn(),
  clear: jest.fn(),
  submit: jest.fn(),
};
let mockState: Record<string, unknown>;

jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ state: mockState, controller: mockController }),
}));
jest.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ colors: mockColors.light, scheme: "light" }),
}));
function resetState(overrides: Record<string, unknown> = {}) {
  mockState = {
    draft: "",
    intent: undefined,
    scope: globalSearchScope(),
    ...overrides,
  };
}

function Harness({
  initial,
  filterCount = 0,
  onBack = jest.fn(),
  onFilters = jest.fn(),
}: {
  initial: number;
  filterCount?: number;
  onBack?: () => void;
  onFilters?: () => void;
}) {
  const progress = useSharedValue(initial);
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <SearchHeader
        inputRef={React.createRef()}
        filtersRef={React.createRef<View>()}
        onBack={onBack}
        onFilters={onFilters}
        filterCount={filterCount}
        progress={progress}
      />
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();

  resetState();
});

it("types into the shared field and submits on the return key", () => {
  const view = render(<Harness initial={1} />);
  const input = view.getByLabelText("Search all your saves");
  expect(input.props.placeholder).toBe("Search your saves");
  fireEvent.changeText(input, "garden");
  expect(mockController.draft).toHaveBeenCalledWith("garden");
  fireEvent(input, "submitEditing");
  expect(mockController.submit).toHaveBeenCalledTimes(1);
});

it("shows Clear only with a draft and clears through the controller", () => {
  const view = render(<Harness initial={1} />);
  expect(view.queryByLabelText("Clear search")).toBeNull();
  mockState.draft = "garden";
  view.rerender(<Harness initial={1} />);
  fireEvent.press(view.getByLabelText("Clear search"));
  expect(mockController.clear).toHaveBeenCalledTimes(1);
});

it("shows Find only when the draft differs from the submitted query", () => {
  const view = render(<Harness initial={1} />);
  expect(view.queryByLabelText("Find")).toBeNull();
  mockState.draft = "garden";
  view.rerender(<Harness initial={1} />);
  fireEvent.press(view.getByLabelText("Find"));
  expect(mockController.submit).toHaveBeenCalledTimes(1);
  mockState.draft = "garden";
  mockState.intent = { query: "garden" };
  view.rerender(<Harness initial={1} />);
  expect(view.queryByLabelText("Find")).toBeNull();
});

it("wires Back and Filters and reports the filter count", () => {
  const onBack = jest.fn();
  const onFilters = jest.fn();
  const view = render(
    <Harness
      initial={1}
      filterCount={2}
      onBack={onBack}
      onFilters={onFilters}
    />,
  );
  expect(view.getByText("2 filters applied")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Back to Home"));
  expect(onBack).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByLabelText("Filters, 2 applied"));
  expect(onFilters).toHaveBeenCalledTimes(1);
});

it("names the unfiltered scope when no filters are applied", () => {
  const view = render(<Harness initial={1} />);
  expect(view.getByText("All your saves")).toBeTruthy();
  expect(view.getByText("Including Archive")).toBeTruthy();
  expect(view.getByLabelText("Filters")).toBeTruthy();
});

it.each([0, 0.5, 1])(
  "reveals the scope and Back together at progress %s",
  (initial) => {
    const view = render(<Harness initial={initial} />);
    expect(view.getByTestId("search-scope")).toHaveStyle({ opacity: initial });
    expect(view.getByTestId("search-back")).toHaveStyle({ opacity: initial });
  },
);
