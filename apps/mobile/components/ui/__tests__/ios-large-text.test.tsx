import React from "react";
import { PixelRatio, StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { BookmarkCard } from "@/components/BookmarkCard";
import { readerText } from "@/components/bookmark/Reader";
import { KeyPoints } from "@/components/KeyPoints";
import { Copy } from "../Copy";
import { Sheet } from "../Sheet";
import { HomeComments } from "@/components/home/Comments";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 402, height: 874, scale: 3, fontScale: mockFontScale }) }));
jest.mock("@/contexts/PreferencesContext", () => ({ usePreferences: () => ({ appearance: "light" }) }));
jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock("@/components/Recommendation", () => ({ domain: (url: string) => new URL(url).hostname }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { comments: () => new Promise(() => {}) } }));
beforeEach(() => { mockFontScale = 1; });

const bare = { id: "a", sourceUrl: "https://slowpress.example/reading", processingStatus: "processing" } as never;

describe("on iOS", () => {
  it("leaves half a pixel under text, so rounding never costs it the last line", () => {
    const room = 0.5 / PixelRatio.get();
    const view = render(<Copy>Your library and highlights stay private.</Copy>);
    expect(StyleSheet.flatten(view.getByText(/stay private/).props.style).paddingBottom).toBe(room);
    expect(readerText(18).paddingBottom).toBe(room);
  });

  it("lets an address wrap at its dots and slashes when the text is large, and reads it unchanged", () => {
    const view = render(<Copy>slowpress.example/reading</Copy>);
    expect(view.getByText("slowpress.example/reading")).toBeTruthy();
    mockFontScale = 3.1;
    view.rerender(<Copy>slowpress.example/reading</Copy>);
    expect(view.getByText("slowpress.\u200Bexample/\u200Breading").props.accessibilityLabel).toBe("slowpress.example/reading");
    view.rerender(<Copy>{"code.example"}{" · 3.5 min"}</Copy>);
    expect(view.getByLabelText("code.example · 3.5 min").props.children).toEqual(["code.\u200Bexample", " · 3.5 min"]);
    // Copied text must still be the address.
    view.rerender(<Copy selectable>https://slowpress.example/reading</Copy>);
    expect(view.getByText("https://slowpress.example/reading")).toBeTruthy();
    const points = render(<KeyPoints points={[{ term: "slowpress.example", text: "Paper maps" }]} />);
    expect(points.getByText("slowpress.example")).toBeTruthy();
  });

  it("lets a story's comment box follow the comments once large text would leave them no room", () => {
    const item = { bookmark: { id: "a", title: "Paper maps", commentCount: 0 } } as never;
    const sheet = <HomeComments item={item} visible offline={false} onCount={() => {}} onClose={() => {}} />;
    const view = render(sheet);
    const pinned = () => view.UNSAFE_getByType(Sheet).props.footer;
    expect(pinned()).toBeTruthy();
    mockFontScale = 3.1;
    view.rerender(React.cloneElement(sheet));
    expect(pinned()).toBeUndefined();
    expect(view.getByText("Post comment")).toBeTruthy();
  });

  it("puts a save before its actions button, and names the button for an untitled save", () => {
    const view = render(<BookmarkCard bookmark={bare} onActions={() => {}} />);
    expect(view.getByLabelText("Actions for slowpress.example")).toBeTruthy();
    // VoiceOver goes by where things start: the card must not start below the button beside it.
    const [card, actions] = view.getAllByRole("button");
    const top = (node: typeof card) => StyleSheet.flatten(typeof node.props.style === "function" ? node.props.style({ pressed: false }) : node.props.style).marginTop ?? 0;
    expect(top(card)).toBeLessThanOrEqual(top(actions));
  });
});
