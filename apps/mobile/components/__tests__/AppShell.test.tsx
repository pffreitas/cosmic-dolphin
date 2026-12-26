import React from "react";
import { Text } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { BrandMark } from "@/components/BrandMark";
import { Settings } from "lucide-react-native";
import { IconButton } from "../ui/IconButton";
import { colors } from "@/constants/theme";
import { AppShell } from "../AppShell";
import { DetailFrame } from "../web-bookmark/Frame";

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
const mockFresh = jest.fn();
let mockPrevious = "(tabs)";

jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) =>
    jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@react-navigation/native", () => ({
  useNavigationState: (select: (state: unknown) => unknown) =>
    select({
      index: 1,
      routes: [{ name: mockPrevious }, { name: "bookmark" }],
    }),
}));
jest.mock("@/contexts/SearchContext", () => ({
  useNativeSearch: () => ({ controller: { fresh: mockFresh } }),
}));
jest.mock("@/contexts/PreferencesContext", () => ({
  usePreferences: () => ({ appearance: "light" }),
}));
jest.mock("@/components/web-home/FloatingNavigation", () => ({
  FloatingNavigation: () => null,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  mockPrevious = "(tabs)";
});

it.each([
  ["home", 1],
  ["library", 0],
] as const)(
  "shows the mark on Home only, and opens search from %s",
  (place, marks) => {
    const view = render(<AppShell place={place}>{null}</AppShell>);
    expect(view.UNSAFE_queryAllByType(BrandMark)).toHaveLength(marks);
    expect(view.queryAllByLabelText("Go back")).toHaveLength(1 - marks);
    fireEvent.press(view.getByLabelText("Search all your saves"));
    expect(mockFresh).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/search",
      params: { from: place },
    });
  },
);

it("shows Back and the same search field on every other page", () => {
  const view = render(
    <AppShell trailing={<Text>Extra</Text>}>{null}</AppShell>,
  );
  expect(view.UNSAFE_queryByType(BrandMark)).toBeNull();
  expect(view.getByText("Extra")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Search all your saves"));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/search",
    params: { from: "page" },
  });
  fireEvent.press(view.getByLabelText("Go back"));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it("returns Home when there is nothing to go back to", () => {
  mockRouter.canGoBack.mockReturnValue(false);
  const view = render(<AppShell>{null}</AppShell>);
  fireEvent.press(view.getByLabelText("Go back"));
  expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)");
});

it("shows a title instead of search where there is nothing to search", () => {
  const view = render(<AppShell title="Cosmic Dolphin">{null}</AppShell>);
  expect(view.getByRole("header", { name: "Cosmic Dolphin" })).toBeTruthy();
  expect(view.queryByLabelText("Search all your saves")).toBeNull();
});

it.each([
  ["(tabs)", "Go back"],
  ["search", "Back to search"],
])("keeps search on a saved page opened from %s", (previous, label) => {
  mockPrevious = previous;
  const view = render(<DetailFrame>{null}</DetailFrame>);
  expect(view.getByLabelText("Search all your saves")).toBeTruthy();
  expect(view.getByLabelText(label)).toBeTruthy();
});
it("draws a shared part in the night sky's colours when it sits in the header", () => {
  const button = <IconButton icon={Settings} label="Settings" onPress={() => {}} />;
  const ink = (view: ReturnType<typeof render>) => view.UNSAFE_getAllByType(Settings).map(icon => icon.props.color);
  expect(ink(render(<AppShell trailing={button}>{button}</AppShell>))).toEqual([colors.light.skyMuted, colors.light.fgSecondary]);
});
