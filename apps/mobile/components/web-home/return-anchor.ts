import { homeKey } from "./data";
import type { HomeBlock, HomeRowBlock } from "./placement";

/** A place on Home: a story, a digest, or one card of a shelf. */
export interface HomePlace { block: string; card?: string }

/**
 * Where the reader lands when `place` may have been removed. A story gives way to the next surviving
 * bookmark story, else the previous one. A card gives way inside its shelf first.
 * `placed` is the whole layout, so it still knows the order around what is gone.
 */
export function survivor({ block, card }: HomePlace, placed: HomeBlock[], visible: HomeBlock[]): HomePlace | undefined {
  const at = placed.findIndex(entry => entry.key === block);
  if (at < 0) return;
  const shown = visible.find(entry => entry.key === block);
  if (shown?.type === "row") return { block };
  const shelf = placed[at];
  if (shown && shelf.type === "shelf") {
    if (!card) return { block };
    const cards = shelf.cards.map(entry => homeKey(entry)!);
    const next = nearest(cards, cards.indexOf(card), new Set(shown.cards.map(entry => homeKey(entry)!)));
    return { block, card: next };
  }
  const stories = new Set(visible.filter((entry): entry is HomeRowBlock => entry.type === "row" && !!entry.item.bookmark).map(entry => entry.key));
  const next = nearest(placed.map(entry => entry.key), at, stories);
  return next ? { block: next } : undefined;
}

function nearest(keys: string[], from: number, kept: ReadonlySet<string>) {
  return keys.slice(Math.max(0, from)).find(key => kept.has(key)) ?? keys.slice(0, Math.max(0, from)).reverse().find(key => kept.has(key));
}
