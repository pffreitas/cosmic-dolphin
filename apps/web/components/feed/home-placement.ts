import type { FeedFeedbackRequest } from "@cosmic-dolphin/api-client";

import type { HomeBookmarkEntry, HomeEntry, HomeResume, HomeSectionEntry } from "./home-data";

/**
 * Where everything goes on Home: docs/specs/2026-12-20-home-feed.md §8.4.
 * Mobile implements the same two functions, and both run
 * packages/apispec/fixtures/home-placement.json.
 */

export const RECENT_SHELF_SIZE = 5;
export const TOPIC_SHELF_SIZE = 6;
const TOPIC_SHELF_MINIMUM = 2;
const ANCHOR_STORIES = [1, 3];

/** How far into each in-progress card on the recent shelf the reader is, by bookmark id. */
export type HomeProgress = ReadonlyMap<string, { percent: number; minutesLeft?: number }>;

export type HomeBlock =
  | {
      type: "shelf";
      key: string;
      section: HomeSectionEntry;
      cards: HomeBookmarkEntry[];
      /** Set when in-progress saves lead the shelf, by bookmark id. */
      progress?: HomeProgress;
    }
  | { type: "row"; key: string; entry: HomeEntry };

/** Bookmark id to how far its removal reaches. `story` leaves shelf cards alone. */
export type HomeRemovals = Record<string, { reach: "everywhere" | "story"; sequence: number }>;

export function isStory(block: HomeBlock): boolean {
  return block.type === "row" && block.entry.kind === "bookmark";
}

function ranked(page: HomeEntry[], index: number): HomeEntry[] {
  const rows = page.filter((entry) => entry.kind === "digest" || !entry.processing);
  const lead = index === 0 ? rows.findIndex((entry) => entry.kind === "bookmark") : 0;
  return lead > 0 ? [rows[lead], ...rows.slice(0, lead), ...rows.slice(lead + 1)] : rows;
}

/**
 * The held rows and sections in display order, as if nothing were hidden, so
 * a removal can never move anything else.
 */
export function placeHome({ pages, sections }: { pages: HomeEntry[][]; sections: HomeSectionEntry[] }): HomeBlock[] {
  const blocks: HomeBlock[] = [];
  const displayed = new Set<string>();
  const shelve = (section: HomeSectionEntry, cards: HomeBookmarkEntry[]) => {
    cards.forEach((card) => displayed.add(card.identity));
    blocks.push({ type: "shelf", key: section.key, section, cards });
  };

  const recent = sections.find((section) => section.kind === "recent_saves");
  if (recent) shelve(recent, recent.entries.slice(0, RECENT_SHELF_SIZE));

  const untried = sections.filter((section) => section.kind === "topic");
  let stories = 0;
  for (const entry of pages.flatMap(ranked)) {
    if (displayed.has(entry.identity)) continue;
    displayed.add(entry.identity);
    blocks.push({ type: "row", key: entry.key, entry });
    if (entry.kind !== "bookmark" || !ANCHOR_STORIES.includes(++stories)) continue;
    for (let section = untried.shift(); section; section = untried.shift()) {
      const cards = section.entries.filter((card) => !displayed.has(card.identity));
      if (cards.length < TOPIC_SHELF_MINIMUM) continue;
      shelve(section, cards.slice(0, TOPIC_SHELF_SIZE));
      break;
    }
  }
  return blocks;
}

export const RESUME_SHELF_SIZE = 3;

/**
 * The recent shelf, led by up to three in-progress saves and then its own
 * cards minus those. Pure and cheap, so it runs at render time on the current
 * resume list; with no recent shelf, one is made in the same top slot.
 */
export function withResume(blocks: HomeBlock[], resume: HomeResume[]): HomeBlock[] {
  const lead = resume.slice(0, RESUME_SHELF_SIZE);
  if (lead.length === 0) return blocks;
  const index = blocks.findIndex((block) => block.type === "shelf" && block.section.kind === "recent_saves");
  const found = blocks[index];
  const existing = found?.type === "shelf" ? found : undefined;
  const section: HomeSectionEntry = existing?.section ?? { kind: "recent_saves", key: "recent_saves", title: "Your last saves", entries: [] };
  const taken = new Set(lead.map(({ entry }) => entry.bookmarkId));
  const merged: HomeBlock = {
    type: "shelf",
    key: existing?.key ?? section.key,
    section,
    cards: [...lead.map(({ entry }) => entry), ...(existing?.cards ?? []).filter((card) => !taken.has(card.bookmarkId))],
    progress: new Map(lead.map(({ entry, percent, minutesLeft }) => [entry.bookmarkId, { percent, minutesLeft }])),
  };
  return existing ? blocks.map((block, at) => (at === index ? merged : block)) : [merged, ...blocks];
}

/** A save in progress leads the recent shelf, so no story or topic card repeats it. Like a removal, it never moves another block. */
export function withoutResumed(blocks: HomeBlock[]): HomeBlock[] {
  const recent = blocks.find((block) => block.type === "shelf" && block.section.kind === "recent_saves");
  const progress = recent?.type === "shelf" ? recent.progress : undefined;
  const resumed = new Set(recent?.type === "shelf" && progress ? recent.cards.filter((card) => progress.has(card.bookmarkId)).map((card) => card.bookmarkId) : []);
  if (resumed.size === 0) return blocks;
  return blocks.flatMap((block): HomeBlock[] => {
    if (block === recent) return [block];
    if (block.type === "row") return block.entry.kind === "bookmark" && resumed.has(block.entry.bookmarkId) ? [] : [block];
    const cards = block.cards.filter((card) => !resumed.has(card.bookmarkId));
    return cards.length > 0 ? [{ ...block, cards }] : [];
  });
}

const normalized = (topic: string) => topic.trim().toLowerCase();

/** Only filters. An emptied shelf goes, and nothing takes its place. */
export function visibleBlocks(blocks: HomeBlock[], removals: HomeRemovals, feedback: FeedFeedbackRequest[]): HomeBlock[] {
  const dismissed = new Set(feedback.flatMap((sent) => (sent.kind === "not_interested" && sent.bookmarkId ? [sent.bookmarkId] : [])));
  const muted = new Set(feedback.flatMap((sent) => (sent.kind === "mute_topic" && sent.topic ? [normalized(sent.topic)] : [])));
  const domains = new Set(feedback.flatMap((sent) => (sent.kind === "fewer_domain" && sent.domain ? [sent.domain] : [])));
  const gone = (entry: HomeBookmarkEntry) => removals[entry.bookmarkId]?.reach === "everywhere" || dismissed.has(entry.bookmarkId);
  const silenced = (entry: HomeBookmarkEntry) => entry.tags.some((tag) => muted.has(normalized(tag)));

  return blocks.flatMap((block): HomeBlock[] => {
    if (block.type === "row") {
      const { entry } = block;
      if (entry.kind === "digest") return [block];
      const hidden = entry.bookmarkId in removals || dismissed.has(entry.bookmarkId) || silenced(entry) || (entry.domain !== undefined && domains.has(entry.domain));
      return hidden ? [] : [block];
    }
    const { section } = block;
    if (section.kind === "topic" && muted.has(section.topic)) return [];
    const cards = block.cards.filter((card) => !gone(card) && !(section.kind === "topic" && silenced(card)));
    return cards.length > 0 ? [{ ...block, cards }] : [];
  });
}
