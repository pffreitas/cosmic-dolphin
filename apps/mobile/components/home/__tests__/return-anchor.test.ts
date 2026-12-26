import { FeedItemFromJSON, HomeSectionFromJSON } from "@cosmic-dolphin/api-client";
import { placeHome, visibleBlocks, type RemovalReach } from "../placement";
import { survivor } from "../return-anchor";

const save = (id: string) => ({ type: "own_save", bookmark: { id, userId: "reader", title: id, sourceUrl: `https://${id}.example`, createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", processingStatus: "completed" } });
const digest = { type: "digest", digest: { id: "week", title: "Week", summary: "", keyPoints: [], sources: [], coherence: 1, createdAt: "2026-12-01T10:00:00Z", likeCount: 0, isPublic: false } };
const placed = placeHome({
  pages: [[save("one"), save("two"), digest, save("three"), save("four")].map(FeedItemFromJSON)],
  sections: [
    HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: ["a", "b", "c"].map(save) }),
    HomeSectionFromJSON({ kind: "topic", title: "Tides", topic: "tides", matchingCount: 4, items: ["x", "y"].map(save) }),
  ],
  retained: new Set(),
});
const land = (place: { block: string; card?: string }, removed: Record<string, RemovalReach> = {}) =>
  survivor(place, placed, visibleBlocks(placed, new Map(Object.entries(removed).map(([id, reach]) => [id, { reach }]))));
const story = (id: string) => ({ block: `bookmark:${id}` });
const card = (id: string, shelf = "shelf:recent_saves") => ({ block: shelf, card: `bookmark:${id}` });

it.each([
  ["a story that stayed", story("two"), {}, story("two")],
  ["a digest", { block: "digest:week" }, {}, { block: "digest:week" }],
  ["the next story, past a shelf", story("one"), { one: "story" }, story("two")],
  ["the next story, past a digest", story("two"), { two: "everywhere" }, story("three")],
  ["the next story that survived too", story("two"), { two: "story", three: "everywhere" }, story("four")],
  ["the previous story, after the last one went", story("four"), { four: "everywhere" }, story("three")],
  ["a card marked Done, which stays", card("b"), { b: "story" }, card("b")],
  ["the next card", card("b"), { b: "everywhere" }, card("c")],
  ["the previous card, after the last one went", card("c"), { c: "everywhere" }, card("b")],
  ["the next story, when the shelf emptied", card("x", "shelf:tides"), { x: "everywhere", y: "everywhere" }, story("two")],
] as const)("lands on %s", (_name, place, removed, want) => {
  expect(land(place, removed as unknown as Record<string, RemovalReach>)).toEqual(want);
});

it("has nowhere to land when no story is left, or the edition no longer holds the place", () => {
  expect(land(story("one"), { one: "story", two: "story", three: "story", four: "story" })).toBeUndefined();
  expect(land(story("gone"))).toBeUndefined();
});
