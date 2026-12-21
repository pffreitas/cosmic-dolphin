/** The topic rules of Home's shelves - docs/specs/2026-12-20-home-feed.md §8.4. */

export interface TopicCandidate {
  id: string;
  tags: string[] | null;
}

export interface TopicShelf {
  /** The normalized tag. */
  topic: string;
  title: string;
  /** Every candidate with the topic, including the ones not in `ids`. */
  matchingCount: number;
  ids: string[];
}

const MIN_MATCHES = 4;
const MIN_CARDS = 2;
/** Six cards on screen, plus the three stories a client can show before its last shelf. */
const MAX_CARDS = 9;
/** Clients show two and can skip one. */
const MAX_SHELVES = 3;
const INITIALISMS = new Set(["ai", "api", "ui", "ux"]);

/**
 * Largest topic first. A save goes to one shelf only, and never to a shelf
 * when it is already among `recentIds`. `candidates` arrive newest first.
 */
export function selectTopicShelves(candidates: TopicCandidate[], recentIds: string[]): TopicShelf[] {
  const saves = new Map<string, string[]>();
  for (const { id, tags } of candidates) {
    for (const key of new Set((tags ?? []).map((tag) => tag.trim().toLowerCase()))) {
      if (!key) continue;
      const matches = saves.get(key);
      if (matches) matches.push(id);
      else saves.set(key, [id]);
    }
  }
  const ranked = [...saves]
    .filter(([, matches]) => matches.length >= MIN_MATCHES)
    .sort(([a, aIds], [b, bIds]) => bIds.length - aIds.length || compareCodePoints(a, b));

  const claimed = new Set(recentIds);
  const shelves: TopicShelf[] = [];
  for (const [topic, matches] of ranked) {
    if (shelves.length === MAX_SHELVES) break;
    const ids = matches.filter((id) => !claimed.has(id)).slice(0, MAX_CARDS);
    if (ids.length < MIN_CARDS) continue;
    ids.forEach((id) => claimed.add(id));
    shelves.push({ topic, title: topicTitle(topic), matchingCount: matches.length, ids });
  }
  return shelves;
}

function topicTitle(topic: string): string {
  return topic
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((word) => INITIALISMS.has(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** UTF-8 byte order is code point order. JavaScript's `<` compares UTF-16 units. */
function compareCodePoints(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}
