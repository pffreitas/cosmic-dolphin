import type { Bookmark as BookmarkRow } from "../../database/schema";
import { mapDatabaseRowToBookmark } from "../../services/bookmark.service";
import { heroImage, parseHomeLead, toHomeFeedItem } from "../../services/home-item";

const HERO = "https://cdn.example.com/hero.jpg";

function row(overrides: Partial<BookmarkRow> = {}): BookmarkRow {
  return {
    id: "save-1",
    user_id: "owner-1",
    source_url: "https://example.com/a",
    title: "Navigating with grid-like representations",
    metadata: { titleOrigin: "pipeline", openGraph: { image: HERO, favicon: "https://example.com/favicon.ico" } },
    home_headline: "An agent found a new route to a goal it remembered",
    home_opener: "DeepMind's agent took shortcuts through doors it had never seen open.",
    processing_status: "completed",
    processing_failure_code: null,
    is_private_link: false,
    user_note: "a private note",
    created_at: new Date("2026-12-01T00:00:00Z"),
    updated_at: new Date("2026-12-01T00:00:00Z"),
    ...overrides,
  } as BookmarkRow;
}

const ineligible: [string, Partial<BookmarkRow>][] = [
  ["processing", { processing_status: "processing" }],
  ["idle", { processing_status: "idle" }],
  ["failed", { processing_status: "failed" }],
  ["completed with a failure code", { processing_failure_code: "paywall" }],
  ["a private link", { is_private_link: true }],
];

describe("parseHomeLead", () => {
  it.each(["](#)", "](cut)", "](...)", "})", "}}", ")", "</br>", "|", "**", "','headline':'x'}`</br>"])("drops %s after a finished opener", (tail) => {
    expect(parseHomeLead({ headline: "Fine", opener: `It took a shortcut.${tail}` })).toEqual({ headline: "Fine", opener: "It took a shortcut." });
  });

  it.each([
    "It took a shortcut (the first one it had seen.)",
    "The agent finished it “in one try.”",
    "It followed talks in the U.S.-led",
  ])("keeps the end of %s", (opener) => {
    expect(parseHomeLead({ headline: "Fine", opener })).toEqual({ headline: "Fine", opener });
  });

  it("trims both halves", () => {
    expect(parseHomeLead({ headline: "  A finding \n", opener: "\tA detail. " })).toEqual({ headline: "A finding", opener: "A detail." });
  });

  it("accepts exactly 80 and 160 Unicode scalars, counting an astral character once", () => {
    const lead = { headline: "🧭".repeat(80), opener: "🧭".repeat(160) };
    expect(parseHomeLead(lead)).toEqual(lead);
  });

  it.each([
    ["an 81-scalar headline", { headline: "x".repeat(81), opener: "Fine." }],
    ["a 161-scalar opener", { headline: "Fine", opener: "x".repeat(161) }],
    ["a blank headline", { headline: " \n ", opener: "Fine." }],
    ["a blank opener", { headline: "Fine", opener: "   " }],
    ["a missing half", { headline: "Fine" }],
    ["a headline that trails off", { headline: "An agent found a new…", opener: "Fine." }],
    ["an opener that trails off", { headline: "Fine", opener: "It took a shortcut through..." }],
    ["an opener with code inside it", { headline: "Fine", opener: "It took a [direct route](#) to its goal." }],
    ["a headline with a tag", { headline: "Fine</br>", opener: "It took a shortcut." }],
  ])("rejects the whole pair for %s", (_name, raw) => {
    expect(parseHomeLead(raw)).toBeNull();
  });
});

describe("heroImage", () => {
  const withImage = (openGraph: Record<string, unknown>) => row({ metadata: { openGraph } as BookmarkRow["metadata"] });

  it("shows a YouTube poster without needing the page's images", () => {
    const poster = "https://i.ytimg.com/vi/abc/hqdefault.jpg";
    expect(heroImage(withImage({ site_name: "YouTube", image: poster }), undefined)).toBe(poster);
  });

  it("shows an og:image that the readable body also carries, comparing normalised URLs", () => {
    expect(heroImage(withImage({ image: "https://CDN.example.com:443/hero.jpg" }), [{ url: "https://cdn.example.com/other.png" }, { url: HERO }])).toBe(HERO);
  });

  it.each([
    ["the og:image is absent from the readable body", { image: HERO }, [{ url: "https://cdn.example.com/hero.jpg?w=400" }]],
    ["the save has no stored images", { image: HERO }, undefined],
    ["the og:image is the favicon", { image: HERO, favicon: HERO }, [{ url: HERO }]],
    ["the og:image is not https", { image: "http://cdn.example.com/hero.jpg" }, [{ url: "http://cdn.example.com/hero.jpg" }]],
    ["the og:image is relative", { image: "/hero.jpg" }, [{ url: "/hero.jpg" }]],
    ["there is no og:image", {}, [{ url: HERO }]],
    ["a YouTube save has a poster from another host", { site_name: "YouTube", image: HERO }, undefined],
    ["another site points at i.ytimg.com", { site_name: "Blog", image: "https://i.ytimg.com/vi/abc/0.jpg" }, undefined],
  ])("shows none when %s", (_name, openGraph, images) => {
    expect(heroImage(withImage(openGraph), images)).toBeUndefined();
  });

  it.each(ineligible)("shows none for a save that is %s", (_name, state) => {
    expect(heroImage(row(state), [{ url: HERO }])).toBeUndefined();
  });
});

describe("toHomeFeedItem", () => {
  it("leads with the stored pair and the hero, and keeps the stored title in the bookmark", () => {
    const item = toHomeFeedItem("own_save", row(), [{ url: HERO }]);
    expect(item.lead).toEqual({ headline: "An agent found a new route to a goal it remembered", opener: "DeepMind's agent took shortcuts through doors it had never seen open." });
    expect(item.image).toBe(HERO);
    expect(item.bookmark?.title).toBe("Navigating with grid-like representations");
  });

  it("puts the owner's title before the generated headline, trimmed and uncapped", () => {
    const mine = `My own ${"long ".repeat(30)}title`;
    const item = toHomeFeedItem("own_save", row({ title: `  ${mine} `, metadata: { titleOrigin: "owner" } }), undefined);
    expect(item.lead).toEqual({ headline: mine, opener: "DeepMind's agent took shortcuts through doors it had never seen open." });
  });

  it("keeps the generated headline when the owner's title is blank", () => {
    const item = toHomeFeedItem("own_save", row({ title: "  ", metadata: { titleOrigin: "owner" } }), undefined);
    expect(item.lead?.headline).toBe("An agent found a new route to a goal it remembered");
  });

  it("omits the lead for an owner's title without a stored pair", () => {
    const item = toHomeFeedItem("own_save", row({ metadata: { titleOrigin: "owner" }, home_headline: null, home_opener: null }), undefined);
    expect(item).not.toHaveProperty("lead");
    expect(item).not.toHaveProperty("image");
  });

  it.each(ineligible)("omits both for a save that is %s", (_name, state) => {
    const item = toHomeFeedItem("own_save", row(state), [{ url: HERO }]);
    expect(item).not.toHaveProperty("lead");
    expect(item).not.toHaveProperty("image");
  });

  it.each(["followed_save", "reshare"] as const)("strips the owner's private capture fields from a %s", (type) => {
    const item = toHomeFeedItem(type, row(), undefined);
    expect(item.lead).toBeDefined();
    expect(item.bookmark).not.toHaveProperty("userNote");
  });
});

it("never puts the pair or the title's origin on a Bookmark", () => {
  const text = JSON.stringify(mapDatabaseRowToBookmark(row()));
  expect(text).not.toContain("found a new route");
  expect(text).not.toContain("took shortcuts");
  expect(text).not.toContain("titleOrigin");
});
