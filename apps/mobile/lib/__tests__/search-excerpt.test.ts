import { evidenceSegments } from "@/components/search/SearchUI";
import { excerptSegments, withoutMarkdown } from "../search-excerpt";

jest.mock("@/contexts/SearchContext", () => ({}));
jest.mock("@/hooks/useTheme", () => ({}));

const shown = (text: string, query: string, inline = true) => {
  const segments = withoutMarkdown(evidenceSegments(text, [], query), {
    inline,
  });
  return (inline ? excerptSegments(segments) : segments)
    .map((s) => (s.highlight ? `[${s.text}]` : s.text))
    .join("");
};

it("starts at the sentence that holds the match", () => {
  expect(
    shown("Lines come first. Good type needs room. Then margins.", "type"),
  ).toBe("… Good [type] needs room. Then margins.");
  expect(shown("Good type needs room.", "type")).toBe(
    "Good [type] needs room.",
  );
});

it("starts on a word near the match when its sentence is long", () => {
  const result = shown(`${"word ".repeat(40)}type ends`, "type");
  expect(result).toMatch(/^… (word )+\[type\] ends$/);
  expect(result.indexOf("[")).toBeLessThanOrEqual(42);
});

it("keeps the match when one unbroken word runs up to it", () => {
  expect(shown(`${"x".repeat(80)}type ends`, "type")).toBe("… [type] ends");
});

it("flattens Markdown without moving highlights", () => {
  expect(
    shown(
      "## Key Points\n\n- Some **bold type** here\n- See [type guide](https://a.test/type)",
      "type",
    ),
  ).toBe("Some bold [type] here See [type] guide");
});

it("keeps a heading when the match is in it", () => {
  expect(shown("## Why type matters\n\nText.", "type")).toBe(
    "Why [type] matters Text.",
  );
});

it("keeps headings and bullets readable in the full passage", () => {
  expect(shown("## Key Points\n\n- Good type", "type", false)).toBe(
    "Key Points\n\n• Good [type]",
  );
});

it("leaves passages without a match whole, and handles empty text", () => {
  expect(shown("First. Second.", "zzz")).toBe("First. Second.");
  expect(shown("", "type")).toBe("");
});
