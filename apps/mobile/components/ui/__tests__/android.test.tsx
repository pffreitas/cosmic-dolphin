import React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from "react-native";
import { render } from "@testing-library/react-native";
import { colors, type } from "@/constants/theme";
import { textStyle } from "@/constants/fonts";
import { Sheet } from "../Sheet";
import { SourceCover } from "../SourceCover";
import { TextField } from "../TextField";

jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock("@/contexts/SearchContext", () => ({ useNativeSearch: () => ({}) }));
afterEach(() => jest.restoreAllMocks());

describe("on Android", () => {
  beforeEach(() => { jest.replaceProperty(Platform, "OS", "android"); });

  it("leaves room below a tight title, so the last line keeps its tails", () => {
    for (const role of ["lead", "title1", "page"] as const) {
      const style = textStyle(role);
      expect(style.paddingBottom).toBeGreaterThanOrEqual(type[role].fontSize * 0.08);
      // The room is given back, so nothing on the screen moves.
      expect(style.marginBottom).toBe(-(style.paddingBottom as number));
    }
    expect(textStyle("section").lineHeight).toBeGreaterThanOrEqual(type.section.fontSize * 1.2);
  });

  it("leaves the cover's large letter the same room, for the tail of a Q", () => {
    const view = render(<SourceCover domain="quantamagazine.org" name="Quanta Magazine" />);
    const letter = StyleSheet.flatten(view.getByText("Q", { includeHiddenElements: true }).props.style);
    expect(letter.paddingBottom).toBeGreaterThanOrEqual(44 * 0.08);
    expect(letter.marginBottom).toBe(-(letter.paddingBottom as number));
  });

  it("keeps a sheet above the keyboard", () => {
    const view = render(<Sheet title="Save a link" visible onClose={() => {}}><Text>Link</Text></Sheet>);
    expect(view.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe("padding");
  });

  it("asks for the keyboard once a field that starts focused can be typed in", () => {
    jest.useFakeTimers();
    const view = render(<TextField label="Link" autoFocus />);
    const field = view.UNSAFE_getByType(TextInput);
    expect(field.props.autoFocus).toBeFalsy();
    const focus = jest.spyOn(field.instance, "focus");
    jest.runAllTimers();
    expect(focus).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("gives the header's search field a full touch target", () => {
    jest.isolateModules(() => {
      require("react-native").Platform.OS = "android";
      expect(require("@/components/AppHeader").FIELD_HEIGHT).toBeGreaterThanOrEqual(48);
    });
  });

  it("colours the system's own dialogs and selection handles plum in both themes", () => {
    const res = join(__dirname, "../../../android/app/src/main/res");
    for (const [folder, scheme] of [["values", "light"], ["values-night", "dark"]] as const) {
      expect(readFileSync(join(res, folder, "colors.xml"), "utf8")).toContain(`<color name="colorAccent">${colors[scheme].accent}</color>`);
      // The night folder replaces the whole theme, so both say it.
      expect(readFileSync(join(res, folder, "styles.xml"), "utf8")).toContain('<item name="colorAccent">@color/colorAccent</item>');
    }
  });
});

it("changes nothing about these titles on iOS", () => {
  for (const role of ["lead", "title1", "page", "section"] as const) {
    expect(textStyle(role)).not.toHaveProperty("paddingBottom");
    expect(textStyle(role).lineHeight).toBe(type[role].lineHeight);
  }
});
