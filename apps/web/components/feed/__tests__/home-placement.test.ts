import { describe, expect, it } from "vitest";
import {
  FeedItemFromJSON,
  FeedItemType,
  HomeSectionFromJSON,
  type FeedFeedbackRequest,
  type FeedItem,
} from "@cosmic-dolphin/api-client";

import fixture from "../../../../../packages/apispec/fixtures/home-placement.json";
import { toHomeEntries, toHomeSections, type HomeBookmarkEntry } from "../home-data";
import { placeHome, visibleBlocks, withResume, withoutResumed, type HomeBlock, type HomeRemovals } from "../home-placement";

interface FixtureItem { type: string; sourceUrl?: string; tags?: string[] }
interface FixtureCase {
  name: string;
  input: { recent: string[]; topics: { topic: string; cards: string[] }[]; pages: string[][]; retained?: string[] };
  expected: unknown[];
  removals?: Record<string, "everywhere" | "story">;
  feedback?: FeedFeedbackRequest[];
  expectedVisible?: unknown[];
}

const ITEMS = fixture.items as Record<string, FixtureItem>;
// Only the mobile refill keeps rows the server did not return.
const CASES = (fixture.cases as unknown as FixtureCase[]).filter((entry) => !entry.input.retained);

function payload(id: string) {
  const { type, sourceUrl, tags } = ITEMS[id];
  if (type === "digest") return { type: FeedItemType.Digest, digest: { id, title: id, summary: "", keyPoints: [], sources: [] } };
  return {
    type,
    bookmark: {
      id,
      sourceUrl,
      title: id,
      cosmicTags: tags,
      createdAt: "2026-12-01T00:00:00.000Z",
      processingStatus: type === "pending" ? "processing" : "completed",
    },
  };
}

function editionOf({ recent, topics, pages }: FixtureCase["input"]) {
  return {
    sections: toHomeSections(
      [
        { kind: "recent_saves", title: "Your last saves", items: recent.map(payload) },
        ...topics.map(({ topic, cards }) => ({ kind: "topic", title: topic, topic, matchingCount: cards.length, items: cards.map(payload) })),
      ].map((section) => HomeSectionFromJSON(section)),
    ),
    pages: pages.map((ids) => toHomeEntries(ids.map(payload) as unknown as FeedItem[])),
  };
}

function shape(blocks: HomeBlock[]) {
  return blocks.map((block) => {
    if (block.type === "row") return { type: "row", id: block.entry.subject.id };
    const cards = block.cards.map((card) => card.bookmarkId);
    return block.section.kind === "topic"
      ? { type: "shelf", kind: "topic", topic: block.section.topic, cards }
      : { type: "shelf", kind: "recent_saves", cards };
  });
}

describe("the placement cases web and mobile share", () => {
  it.each(CASES)("$name", ({ input, expected, removals = {}, feedback = [], expectedVisible }) => {
    const placed = placeHome(editionOf(input));
    expect(shape(placed)).toEqual(expected);

    const record: HomeRemovals = Object.fromEntries(
      Object.entries(removals).map(([id, reach], index) => [id, { reach, sequence: index }]),
    );
    expect(shape(visibleBlocks(placed, record, feedback))).toEqual(expectedVisible ?? expected);
  });

  it.each(CASES.filter(({ input }) => input.pages.length > 1))("$name: a later page moves no earlier block", ({ input }) => {
    const whole = shape(placeHome(editionOf(input)));
    const first = shape(placeHome(editionOf({ ...input, pages: input.pages.slice(0, 1) })));
    expect(whole.slice(0, first.length)).toEqual(first);
  });
});

describe("filtering", () => {
  const edition = editionOf({ recent: ["r1"], topics: [{ topic: "ai memory", cards: ["a1", "a2"] }], pages: [["s1", "s2"]] });

  it("hides a story and its cards while Not interested is still being sent", () => {
    const hidden = visibleBlocks(placeHome(edition), {}, [{ kind: "not_interested", bookmarkId: "a1" }]);
    expect(shape(hidden)).toContainEqual({ type: "shelf", kind: "topic", topic: "ai memory", cards: ["a2"] });
  });

  it("skips a section kind it does not know", () => {
    const sections = toHomeSections([HomeSectionFromJSON({ kind: "a_future_kind", title: "Later", items: [payload("a1")] })]);
    expect(shape(placeHome({ ...edition, sections }))).toEqual([{ type: "row", id: "s1" }, { type: "row", id: "s2" }]);
  });
});

describe("withResume", () => {
  const card = (id: string) => toHomeEntries([FeedItemFromJSON({ type: "own_save", bookmark: { id, title: id, sourceUrl: `https://${id}.example`, createdAt: "2026-12-01T00:00:00.000Z", processingStatus: "completed" } })])[0] as HomeBookmarkEntry;
  const resume = (id: string, percent = 50) => ({ entry: card(id), percent });
  const shelf = (key: string, kind: "recent_saves" | "topic", ids: string[]): HomeBlock => ({
    type: "shelf",
    key,
    section: kind === "topic" ? { kind, key, title: "Topic", topic: "t", matchingCount: ids.length, entries: ids.map(card) } : { kind, key, title: "Your last saves", entries: ids.map(card) },
    cards: ids.map(card),
  });
  const ids = (block: HomeBlock) => (block.type === "shelf" ? block.cards.map((entry) => entry.bookmarkId) : []);

  it("leads the recent shelf with up to three resume cards and removes their duplicates", () => {
    const blocks = [shelf("recent_saves", "recent_saves", ["a", "b", "c", "d"]), shelf("topic:t", "topic", ["x"])];
    const merged = withResume(blocks, [resume("c"), resume("z"), resume("a"), resume("y")]);
    expect(merged.map((block) => block.key)).toEqual(["recent_saves", "topic:t"]);
    expect(ids(merged[0])).toEqual(["c", "z", "a", "b", "d"]);
    const first = merged[0];
    expect(first.type === "shelf" && [...first.progress!.keys()]).toEqual(["c", "z", "a"]);
    expect(merged[1]).toBe(blocks[1]);
  });

  it("prepends a recent shelf when there is none", () => {
    const merged = withResume([shelf("topic:t", "topic", ["x"])], [resume("p", 30)]);
    expect(merged.map((block) => block.key)).toEqual(["recent_saves", "topic:t"]);
    expect(ids(merged[0])).toEqual(["p"]);
  });

  it("keeps a save in progress out of the stories and topic shelves, and empties no shelf it does not have to", () => {
    const row = (id: string): HomeBlock => ({ type: "row", key: `bookmark:${id}`, entry: card(id) });
    const blocks = withResume([shelf("recent_saves", "recent_saves", ["a"]), row("p"), row("s"), shelf("topic:t", "topic", ["p", "x"]), shelf("topic:u", "topic", ["q"])], [resume("p"), resume("q")]);
    const shown = withoutResumed(blocks);
    expect(shown.map((block) => block.key)).toEqual(["recent_saves", "bookmark:s", "topic:t"]);
    expect(ids(shown[0])).toEqual(["p", "q", "a"]);
    expect(ids(shown[2])).toEqual(["x"]);
  });

  it("changes nothing without resume cards", () => {
    const blocks = [shelf("recent_saves", "recent_saves", ["a"])];
    expect(withResume(blocks, [])).toBe(blocks);
  });
});
