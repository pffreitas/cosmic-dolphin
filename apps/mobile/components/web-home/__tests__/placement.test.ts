import type { FeedFeedbackRequest, FeedItem, HomeSection } from "@cosmic-dolphin/api-client";
import fixture from "../../../../../packages/apispec/fixtures/home-placement.json";
import { placeHome, visibleBlocks, type HomeBlock, type RemovalReach } from "../placement";

interface Case {
  name: string;
  input: { recent: string[]; topics: { topic: string; cards: string[] }[]; pages: string[][]; retained?: string[] };
  expected: object[];
  removals?: Record<string, RemovalReach>;
  feedback?: FeedFeedbackRequest[];
  expectedVisible?: object[];
}
const catalogue = fixture.items as Record<string, { type: FeedItem["type"]; sourceUrl?: string; tags?: string[] }>;
function item(id: string): FeedItem {
  const { type, sourceUrl, tags } = catalogue[id];
  if (type === "digest") return { type, digest: { id } } as FeedItem;
  return { type, bookmark: { id, sourceUrl: sourceUrl ?? "", cosmicTags: tags, processingStatus: type === "pending" ? "processing" : "completed" } } as FeedItem;
}
const idOf = (value: FeedItem) => value.bookmark?.id ?? value.digest!.id;
const plain = (blocks: HomeBlock[]) => blocks.map(block => block.type === "row" ? { type: "row", id: idOf(block.item) }
  : { type: "shelf", kind: block.kind, ...(block.kind === "topic" ? { topic: block.topic } : {}), cards: block.cards.map(idOf) });
const held = ({ input }: Case, pages = input.pages) => ({
  pages: pages.map(page => page.map(item)),
  sections: [
    ...(input.recent.length ? [{ kind: "recent_saves", title: "Your last saves", items: input.recent.map(item) }] : []),
    ...input.topics.map(({ topic, cards }) => ({ kind: "topic", title: topic, topic, matchingCount: cards.length, items: cards.map(item) })),
  ] as HomeSection[],
  retained: new Set((input.retained ?? []).map(id => `bookmark:${id}`)),
});

describe("the placement cases web and mobile share", () => {
  it.each(fixture.cases as Case[])("$name", value => {
    const blocks = placeHome(held(value));
    expect(plain(blocks)).toEqual(value.expected);
    const removals = new Map(Object.entries(value.removals ?? {}).map(([id, reach]) => [id, { reach }]));
    expect(plain(visibleBlocks(blocks, removals, value.feedback))).toEqual(value.expectedVisible ?? value.expected);
  });
  it.each(fixture.cases as Case[])("a later page moves nothing already placed: $name", value => {
    const all = plain(placeHome(held(value)));
    value.input.pages.forEach((_, index) => {
      const first = plain(placeHome(held(value, value.input.pages.slice(0, index + 1))));
      expect(all.slice(0, first.length)).toEqual(first);
    });
  });
});
