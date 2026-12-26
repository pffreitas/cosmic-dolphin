import React, { useState } from "react";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { AccessibilityInfo, ActionSheetIOS, Alert, StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Archive, Trash2 } from "lucide-react-native";
import { PARTS } from "@/dev/parts";
import { ActionMenu } from "../ActionMenu";
import { Button } from "../Button";
import { confirm } from "../confirm";
import { Copy } from "../Copy";
import { IconButton } from "../IconButton";
import { ListRow } from "../ListRow";
import { Segmented } from "../Segmented";
import { Sheet } from "../Sheet";
import { Tag } from "../Tag";
import { TextField } from "../TextField";
import { Toast } from "../Toast";
import { colors } from "@/constants/theme";

jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }) }));

let reader = false;
beforeEach(() => {
  mockFontScale = 1;
  reader = false;
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockImplementation(async () => reader);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, number>;

it("shows every part on the parts screen", () => {
  const files = readdirSync(join(__dirname, "..")).filter(file => /\.tsx?$/.test(file)).map(file => file.replace(/\.tsx?$/, ""));
  expect(Object.keys(PARTS).sort()).toEqual(files.filter(name => name !== "theme").sort());
});

it.each(Object.keys(PARTS))("%s has a name and a full touch target on every control", async name => {
  const Part = PARTS[name]!;
  render(<Part />);
  await act(async () => {});
  for (const role of ["button", "radio"] as const) for (const control of screen.queryAllByRole(role)) {
    expect(control.props.accessibilityLabel).toBeTruthy();
    const { minHeight = 0, height = minHeight } = styleOf(control);
    const slop = control.props.hitSlop ?? 0;
    const { top = 0, bottom = 0 } = typeof slop === "number" ? { top: slop, bottom: slop } : slop;
    expect(height + top + bottom).toBeGreaterThanOrEqual(44);
  }
});

it("Button cannot be pressed while it is loading, and says so", () => {
  const press = jest.fn();
  render(<Button loading onPress={press}>Save</Button>);
  fireEvent.press(screen.getByRole("button", { name: "Save", busy: true, disabled: true }));
  expect(press).not.toHaveBeenCalled();
});

it("Button says what it acts on and whether its text is open, and IconButton keeps its own name beside a count", () => {
  render(<><Button about="Tide tables" expanded onPress={() => {}}>Less</Button><IconButton icon={Archive} label="Comments on Tide tables" text="12" onPress={() => {}} /></>);
  expect(screen.getByRole("button", { name: "Less: Tide tables", expanded: true })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Comments on Tide tables" })).toBeTruthy();
  expect(screen.getByText("12")).toBeTruthy();
});

it("labels inside a control stop growing at 1.3 times, and content does not", () => {
  render(<><Button onPress={() => {}}>Save</Button><Copy>Read this</Copy></>);
  expect(screen.getByText("Save").props.maxFontSizeMultiplier).toBe(1.3);
  expect(screen.getByText("Read this").props.maxFontSizeMultiplier).toBeUndefined();
});

it("Copy never cuts a title at large text sizes", () => {
  const title = <Copy role="title2" lines={2}>A long title</Copy>;
  render(title);
  expect(screen.getByText("A long title").props.numberOfLines).toBe(2);
  mockFontScale = 2;
  screen.rerender(<Copy role="title2" lines={2}>A long title</Copy>);
  expect(screen.getByText("A long title").props.numberOfLines).toBeUndefined();
});

it("speaks whether an icon control is on, a row is chosen, and which filter a tag removes", () => {
  const remove = jest.fn();
  render(<><IconButton icon={Archive} label="Keep" selected onPress={() => {}} /><ListRow title="Science" detail="Topic" count={3} selected onPress={() => {}} /><Tag variant="accent" onRemove={remove}>Unread</Tag></>);
  expect(screen.getByRole("button", { name: "Keep", selected: true })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Science, Topic, 3", selected: true })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: /Unread/ }));
  expect(remove).toHaveBeenCalledTimes(1);
});

it("Segmented marks one choice and stacks before a label would be cut", () => {
  const Choice = ({ last }: { last: string }) => { const [value, set] = useState("a"); return <Segmented label="Show" options={[{ label: "All", value: "a" }, { label: last, value: "b" }]} value={value} onChange={set} />; };
  render(<Choice last="Unread" />);
  fireEvent.press(screen.getByRole("radio", { name: "Unread" }));
  expect(screen.getByRole("radio", { name: "Unread", checked: true })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "All", checked: false })).toBeTruthy();
  expect(styleOf(screen.getByLabelText("Show")).flexDirection).toBe("row");
  screen.rerender(<Choice last="Only the saves I have not read" />);
  expect(styleOf(screen.getByLabelText("Show")).flexDirection).toBe("column");
});

it("Segmented moves one mark to the choice", () => {
  const Choice = () => { const [value, set] = useState("a"); return <Segmented label="Show" options={[{ label: "All", value: "a" }, { label: "Unread", value: "b" }]} value={value} onChange={set} />; };
  render(<Choice />);
  const mark = () => styleOf(screen.getByTestId("segmented-thumb"));
  expect(mark()).toMatchObject({ width: "50%", transform: [{ translateX: "0%" }] });
  fireEvent.press(screen.getByRole("radio", { name: "Unread" }));
  expect(mark().transform).toEqual([{ translateX: "100%" }]);
});

it("TextField names itself, speaks its error, and hides a password until asked", () => {
  render(<TextField label="Password" secure error="Too short" value="secret" />);
  const field = screen.getByLabelText("Password");
  expect(field.props.accessibilityHint).toBe("Too short");
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Too short");
  expect(field.props.secureTextEntry).toBe(true);
  fireEvent.press(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
});

it("TextField draws its cursor and selection in the accent", () => {
  render(<TextField label="Link" />);
  expect(screen.getByLabelText("Link").props).toMatchObject({ cursorColor: colors.light.accent, selectionColor: colors.light.accent });
});

it("a new step in a Sheet starts clean, so a field does not look like it is being typed in", () => {
  const ring = (label: string) => styleOf(screen.getByLabelText(label).parent!.parent!).outlineWidth;
  const at = (step: string, label: string) => <Sheet title="Save a link" step={step} visible onClose={() => {}}><TextField label={label} /></Sheet>;
  render(at("link", "Link"));
  fireEvent(screen.getByLabelText("Link"), "focus");
  expect(ring("Link")).toBe(2);
  screen.rerender(at("note", "Note"));
  expect(ring("Note")).toBe(0);
});

it("Sheet cannot be closed while it is saving", () => {
  const close = jest.fn();
  render(<Sheet title="New topic" visible busy onClose={close}><Copy>Name</Copy></Sheet>);
  fireEvent.press(screen.getByRole("button", { name: "Close" }));
  expect(close).not.toHaveBeenCalled();
  screen.rerender(<Sheet title="New topic" visible onClose={close}><Copy>Name</Copy></Sheet>);
  fireEvent.press(screen.getByRole("button", { name: "Close" }));
  expect(close).toHaveBeenCalledTimes(1);
});

it("ActionMenu closes, then does what was chosen, and Cancel does nothing else", () => {
  const show = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => {});
  const calls: string[] = [];
  const menu = (visible: boolean) => <ActionMenu title="Save actions" visible={visible} onClose={() => calls.push("close")} options={[{ label: "Archive", icon: Archive, onPress: () => calls.push("archive") }, { label: "Delete", icon: Trash2, danger: true, disabled: true, onPress: () => calls.push("delete") }]} />;
  render(menu(true));
  const [shown, choose] = show.mock.lastCall!;
  expect(shown).toMatchObject({ options: ["Archive", "Delete", "Cancel"], cancelButtonIndex: 2, destructiveButtonIndex: [1], disabledButtonIndices: [1] });
  choose(0);
  expect(calls).toEqual(["close", "archive"]);
  screen.rerender(menu(false));
  screen.rerender(menu(true));
  show.mock.lastCall![1](2);
  expect(calls).toEqual(["close", "archive", "close"]);
});

it.each([["Delete", true], ["Cancel", false]])("confirm resolves when %s is pressed", async (pressed, answer) => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const asked = confirm({ title: "Delete this save?", action: "Delete", danger: true });
  alert.mock.lastCall![2]!.find(button => button.text === pressed)!.onPress!();
  expect(await asked).toBe(answer);
});

it("Toast leaves by itself, waits longer with an action, and stays for a screen reader", async () => {
  jest.useFakeTimers();
  const close = jest.fn();
  const toast = render(<Toast message="Link copied" onClose={close} />);
  await act(async () => {});
  act(() => { jest.advanceTimersByTime(4000); });
  expect(close).toHaveBeenCalledTimes(1);
  toast.rerender(<Toast message="Save archived" action="Undo" onAction={() => {}} onClose={close} />);
  act(() => { jest.advanceTimersByTime(7900); });
  expect(close).toHaveBeenCalledTimes(1);
  act(() => { jest.advanceTimersByTime(100); });
  expect(close).toHaveBeenCalledTimes(2);
  toast.unmount();
  reader = true;
  render(<Toast message="Save archived" onClose={close} />);
  await act(async () => {});
  act(() => { jest.advanceTimersByTime(60000); });
  expect(close).toHaveBeenCalledTimes(2);
  fireEvent.press(screen.getByRole("button", { name: "Close message" }));
  expect(close).toHaveBeenCalledTimes(3);
});
