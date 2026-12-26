import React from "react";
import { type } from "@/constants/theme";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { DetailReader, SavedText } from "../Reader";
jest.mock("@/contexts/PreferencesContext", () => ({
  usePreferences: () => ({ appearance: "light" }),
}));

it("renders real Markdown headings, lists, a table and a long code line without hiding the content", () => {
  const code =
    "const readingContext = buildContextFromTheSavedArticleAndItsSources();";
  const view = render(
    <DetailReader size={17} onLink={() => {}}
      body={`## Article heading\n\nA paragraph with **bold words** and *emphasis*.\n\n- First point\n- Second point\n\n| Aspect | Before | After |\n| --- | --- | --- |\n| Workflow | Manual | Agents |\n\n\`\`\`ts\n${code}\n\`\`\``}
    />,
  );
  expect(view.getByRole("header", { name: "Article heading" })).toBeTruthy();
  expect(view.getByText("First point")).toBeTruthy();
  expect(view.getByText("Workflow")).toBeTruthy();
  expect(view.getByLabelText("Article table").props.horizontal).toBe(true);
  expect(view.getByLabelText("Article code").props.horizontal).toBe(true);
  expect(view.getByText(code)).toBeTruthy();
});

it("grows headings with the text, numbers a list from where it starts, and hands links to the page", () => {
  const onLink = jest.fn();
  const body = "## Heading\n\nSome words with [a link](https://one.example).\n\n3. Third\n4. Fourth\n\n| Tide |\n| --- |\n| High |\n\n```\ncode()\n```";
  const size = (view: ReturnType<typeof render>, text: string) => StyleSheet.flatten(view.getByText(text).props.style).fontSize;
  const view = render(<DetailReader body={body} size={17} onLink={onLink} />);
  const heading = size(view, "Heading");
  expect(view.getByText("3.")).toBeTruthy();
  expect(view.getByText("4.")).toBeTruthy();
  fireEvent.press(view.getByText("a link"));
  expect(onLink).toHaveBeenCalledWith("https://one.example");
  view.rerender(<DetailReader body={body} size={24} onLink={onLink} />);
  expect(size(view, "Heading")).toBeCloseTo(heading * 24 / 17);
  expect(size(view, "Third")).toBe(24);
  expect(size(view, "High")).toBeCloseTo(type.bodySm.fontSize * 24 / 17);
  expect(size(view, "code()")).toBeCloseTo(type.bodySm.fontSize * 24 / 17);
});
it("shows the page's own words with its headings and lists", () => {
  const view = render(<SavedText size={20} blocks={[{ kind: "heading", text: "Part one" }, { kind: "paragraph", text: "Words." }, { kind: "list_item", text: "A point" }]} />);
  expect(view.getByRole("header", { name: "Part one" })).toBeTruthy();
  expect(StyleSheet.flatten(view.getByText("Words.").props.style).fontSize).toBe(20);
  expect(view.getByText("A point")).toBeTruthy();
});
