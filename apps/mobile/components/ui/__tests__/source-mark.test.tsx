import React from "react";
import { StyleSheet, View } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { colors } from "@/constants/theme";
import { SourceCover } from "../SourceCover";
import { SourceMark } from "../SourceMark";

jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
const hidden = { includeHiddenElements: true };
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style);

it("shows a site's icon, and its letter on its colour when there is none or it fails", () => {
  const view = render(<SourceMark domain="www.tides.example" uri="https://tides.example/favicon.ico" />);
  expect(screen.queryByText("T", hidden)).toBeNull();
  fireEvent(screen.getByTestId("source-icon", hidden), "error");
  expect(screen.getByText("T", hidden)).toBeTruthy();
  const colour = style("source-mark").backgroundColor;
  view.rerender(<SourceMark domain="tides.example" />);
  expect(style("source-mark").backgroundColor).toBe(colour);
});

it("tries a new icon after one failed", () => {
  const view = render(<SourceMark domain="tides.example" uri="https://tides.example/old.ico" />);
  fireEvent(screen.getByTestId("source-icon", hidden), "error");
  view.rerender(<SourceMark domain="tides.example" uri="https://tides.example/new.ico" />);
  expect(screen.getByTestId("source-icon", hidden)).toBeTruthy();
});

it("is a rounded square of 16 or 22, hidden from screen readers", () => {
  render(<SourceMark domain="tides.example" size={22} />);
  expect(style("source-mark")).toMatchObject({ width: 22, height: 22, borderRadius: 4 });
  expect(screen.queryByText("T")).toBeNull();
});

it("covers a missing picture with the site's colour and letter, and names it only where asked", () => {
  render(<SourceCover domain="tides.example" name="The Tide Desk" />);
  expect(screen.getByText("T", hidden)).toBeTruthy();
  expect(screen.getByText("The Tide Desk", hidden)).toBeTruthy();
  screen.unmount();
  render(<View><SourceCover domain="tides.example" /><SourceMark domain="tides.example" /></View>);
  expect(screen.queryByText("The Tide Desk", hidden)).toBeNull();
  expect(style("source-cover").backgroundColor).toBe(style("source-mark").backgroundColor);
});

it("gives an unknown source a plain box", () => {
  render(<SourceCover domain="" />);
  expect(style("source-cover").backgroundColor).toBe(colors.light.bgInset);
  expect(screen.queryByText(/./, hidden)).toBeNull();
});
