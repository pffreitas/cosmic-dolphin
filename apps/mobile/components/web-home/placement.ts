import type { ContinueReadingItem, FeedFeedbackRequest, FeedItem, HomeSection, HomeSectionKind } from "@cosmic-dolphin/api-client";
import { domainFor, homeKey } from "./data";

/** What one rebuild and its later pages returned. Placement is always derived from it, never stored. */
export interface HeldRows {
  pages: FeedItem[][];
  sections: HomeSection[];
  /** Row keys that only the refill kept. They lead page one, so Undo can restore them. */
  retained: ReadonlySet<string>;
}
export interface HomeShelfBlock {
  type: "shelf"; key: string; kind: HomeSectionKind; title: string; topic?: string; matchingCount?: number; cards: FeedItem[];
  /** The cards that resume reading, by bookmark id. */
  progress?: ReadonlyMap<string, ResumeProgress>;
}
export interface ResumeProgress { percent: number; minutesLeft?: number }
export interface HomeRowBlock { type: "row"; key: string; item: FeedItem }
export type HomeBlock = HomeShelfBlock | HomeRowBlock;

/** `everywhere` drops a save's story and its cards. `story` keeps the cards. */
export type RemovalReach = "everywhere" | "story";
export type Removals = ReadonlyMap<string, { reach: RemovalReach }>;

const RECENT_LIMIT = 5;
const RESUME_LIMIT = 3;
const RECENT_KEY = "shelf:recent_saves";
/** The recent shelf's heading while it shows a save in progress. */
export const RESUME_TITLE = "Jump back in";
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

/**
 * Up to three saves in progress lead the recent shelf, which then drops them from its newest.
 * Progress is read again on every focus while the placement is held, so this runs at render time.
 */
export function withResume(blocks: HomeBlock[], resume: ContinueReadingItem[]): HomeBlock[] {
  const lead = resume.slice(0, RESUME_LIMIT);
  if (!lead.length) return blocks;
  const progress = new Map(lead.map(({ bookmark, progress }): [string, ResumeProgress] => {
    const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
    const minutes = bookmark.metadata?.readingTime;
    return [bookmark.id, { percent, minutesLeft: minutes ? Math.max(1, Math.ceil(minutes * (1 - percent / 100))) : undefined }];
  }));
  const recent = blocks.find((block): block is HomeShelfBlock => block.key === RECENT_KEY && block.type === "shelf");
  const merged: HomeShelfBlock = {
    type: "shelf", key: RECENT_KEY, kind: "recent_saves", title: recent?.title ?? RESUME_TITLE, progress,
    cards: [...lead.map(({ bookmark, lead, image }): FeedItem => ({ type: "own_save", bookmark, lead, image })), ...(recent?.cards ?? []).filter(card => !progress.has(card.bookmark!.id))],
  };
  return recent ? blocks.map(block => block === recent ? merged : block) : [merged, ...blocks];
}

/** A save in progress leads the recent shelf, so no story or topic card repeats it. Like a removal, it never moves another block. */
export function withoutResumed(blocks: HomeBlock[]): HomeBlock[] {
  const recent = blocks.find((block): block is HomeShelfBlock => block.type === "shelf" && block.key === RECENT_KEY);
  const resumed = new Set(recent?.cards.flatMap(card => recent.progress?.has(card.bookmark!.id) ? [card.bookmark!.id] : []));
  if (!resumed.size) return blocks;
  return blocks.flatMap((block): HomeBlock[] => {
    if (block === recent) return [block];
    if (block.type === "row") return block.item.bookmark && resumed.has(block.item.bookmark.id) ? [] : [block];
    const cards = block.cards.filter(card => !resumed.has(card.bookmark!.id));
    return cards.length ? [{ ...block, cards }] : [];
  });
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
