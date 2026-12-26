import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { SearchHeader } from "../SearchHeader";
import { globalSearchScope } from "@/lib/search-history";
import { colors } from "@/constants/theme";

const mockController = {
  draft: jest.fn(),
  clear: jest.fn(),
  submit: jest.fn(),
};
let mockState: Record<string, unknown>;

jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ state: mockState, controller: mockController }),
}));
jest.mock("@/contexts/PreferencesContext", () => ({
  usePreferences: () => ({ appearance: "light" }),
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
  from = "home",
  onBack = jest.fn(),
}: {
  initial: number;
  from?: string;
  onBack?: () => void;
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
        onBack={onBack}
        from={from}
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

it("returns through Back and leaves scope and Filters to the results", () => {
  const onBack = jest.fn();
  const view = render(<Harness initial={1} onBack={onBack} />);
  fireEvent.press(view.getByLabelText("Back to Home"));
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(view.queryByText("All your saves")).toBeNull();
  expect(view.queryByLabelText("Filters")).toBeNull();
});

it.each([0, 0.5, 1])("reveals Back at progress %s", (initial) => {
  const view = render(<Harness initial={initial} />);
  expect(view.getByTestId("search-back")).toHaveStyle({ opacity: initial });
  expect(view.getByTestId("search-mark")).toHaveStyle({ opacity: 1 - initial });
});

it.each([
  ["library", "Back to Library"],
  ["page", "Go back"],
  ["", "Go back"],
])("names where Back leads from %j", (from, label) => {
  const view = render(<Harness initial={1} from={from} />);
  expect(view.getByLabelText(label)).toBeTruthy();
});

it.each(["library", "page"])("keeps Back in view when %s already showed it", (from) => {
  const view = render(<Harness initial={0} from={from} />);
  expect(view.getByTestId("search-back")).toHaveStyle({ opacity: 1 });
  expect(view.queryByTestId("search-mark")).toBeNull();
});

it("draws the cursor and selection in the accent that reads on the night sky", () => {
  const view = render(<Harness initial={1} />);
  expect(view.getByLabelText("Search all your saves").props).toMatchObject({ cursorColor: colors.dark.accent, selectionColor: colors.dark.accent });
});
