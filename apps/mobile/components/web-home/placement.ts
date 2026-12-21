import type { FeedFeedbackRequest, FeedItem, HomeSection, HomeSectionKind } from "@cosmic-dolphin/api-client";
import { domainFor, homeKey } from "./data";

/** What one rebuild and its later pages returned. Placement is always derived from it, never stored. */
export interface HeldRows {
  pages: FeedItem[][];
  sections: HomeSection[];
  /** Row keys that only the refill kept. They lead page one, so Undo can restore them. */
  retained: ReadonlySet<string>;
}
export interface HomeShelfBlock { type: "shelf"; key: string; kind: HomeSectionKind; title: string; topic?: string; matchingCount?: number; cards: FeedItem[] }
export interface HomeRowBlock { type: "row"; key: string; item: FeedItem }
export type HomeBlock = HomeShelfBlock | HomeRowBlock;

/** `everywhere` drops a save's story and its cards. `story` keeps the cards. */
export type RemovalReach = "everywhere" | "story";
export type Removals = ReadonlyMap<string, { reach: RemovalReach }>;

const RECENT_LIMIT = 5;
const TOPIC_LIMIT = 6;
const TOPIC_MINIMUM = 2;
const TOPIC_ANCHORS = [1, 3];

export const isSaving = (item: FeedItem) => item.type === "pending" || item.bookmark?.processingStatus === "processing";
const isStory = (item: FeedItem) => !!item.bookmark && !isSaving(item);
/** One source is shown once, whoever saved it. */
const identity = (item: FeedItem) => item.bookmark ? item.bookmark.sourceUrl || item.bookmark.id : homeKey(item);

/** Lays out the held rows. It knows nothing of removals, so hiding a story never moves another block. */
export function placeHome({ pages, sections, retained }: HeldRows): HomeBlock[] {
  const blocks: HomeBlock[] = [];
  const displayed = new Set<string>();
  const shelf = (section: HomeSection, limit: number, minimum: number) => {
    const cards = section.items.filter(item => item.bookmark && !displayed.has(identity(item)!)).slice(0, limit);
    if (cards.length < minimum) return false;
    for (const card of cards) displayed.add(identity(card)!);
    const { kind, title, topic, matchingCount } = section;
    blocks.push({ type: "shelf", key: `shelf:${topic ?? kind}`, kind, title, topic, matchingCount, cards });
    return true;
  };
  const recent = sections.find(section => section.kind === "recent_saves");
  if (recent) shelf(recent, RECENT_LIMIT, 1);
  const untried = sections.filter(section => section.kind === "topic");
  const isRetained = (item: FeedItem) => retained.has(homeKey(item)!);
  let anchors = 0;
  for (const item of firstStoryFirst(pages, isRetained).flat()) {
    const id = identity(item);
    if (!id || isSaving(item) || displayed.has(id)) continue;
    displayed.add(id);
    blocks.push({ type: "row", key: homeKey(item)!, item });
    if (!isStory(item) || isRetained(item) || !TOPIC_ANCHORS.includes(++anchors)) continue;
    while (untried.length && !shelf(untried.shift()!, TOPIC_LIMIT, TOPIC_MINIMUM));
  }
  return blocks;
}

/** Digests never open the ranked rows: the first finished bookmark of page one goes ahead of them. */
function firstStoryFirst([first = [], ...later]: FeedItem[][], isRetained: (item: FeedItem) => boolean) {
  const kept = first.filter(isRetained);
  const returned = first.filter(item => !isRetained(item));
  const lead = returned.find(isStory);
  return [kept, lead ? [lead, ...returned.filter(item => item !== lead)] : returned, ...later];
}

/** Hides what was removed or silenced on this device. Nothing that stays changes place. */
export function visibleBlocks(blocks: HomeBlock[], removals: Removals, feedback: FeedFeedbackRequest[] = []): HomeBlock[] {
  const muted = new Set(feedback.flatMap(entry => entry.kind === "mute_topic" && entry.topic ? [entry.topic.toLowerCase()] : []));
  const fewer = new Set(feedback.flatMap(entry => entry.kind === "fewer_domain" && entry.domain ? [entry.domain] : []));
  const isMuted = (item: FeedItem) => !!item.bookmark?.cosmicTags?.some(tag => muted.has(tag.toLowerCase()));
  return blocks.flatMap((block): HomeBlock[] => {
    if (block.type === "row") {
      const bookmark = block.item.bookmark;
      const hidden = bookmark && (removals.has(bookmark.id) || isMuted(block.item) || fewer.has(domainFor(bookmark.sourceUrl)));
      return hidden ? [] : [block];
    }
    if (block.topic && muted.has(block.topic.toLowerCase())) return [];
    const cards = block.cards.filter(card => removals.get(card.bookmark!.id)?.reach !== "everywhere" && (block.kind === "recent_saves" || !isMuted(card)));
    return cards.length ? [{ ...block, cards }] : [];
  });
}
