import type { RemovalReach } from "@/components/web-home/placement";
import { removeFromHomeFeedCache } from "./home-feed-cache";
import { nextReadingSequence } from "./reading-sequence";

export type RemovalRecord = ReadonlyMap<string, { reach: RemovalReach; sequence: number }>;
interface ReadingState {
  id: string;
  userId: string;
  isArchived?: boolean;
  readAt?: Date | string;
  laterUntil?: Date | string | null;
}
/** Where Home stops showing a save in this state. */
export function removalReach({ isArchived, readAt, laterUntil }: Pick<ReadingState, "isArchived" | "readAt" | "laterUntil">): RemovalReach | undefined {
  if (isArchived) return "everywhere";
  return readAt || laterUntil && new Date(laterUntil).getTime() > Date.now() ? "story" : undefined;
}

const NOTHING: RemovalRecord = new Map();

/**
 * Saves that Home, the reader or Library removed since Home was last built, by owner.
 * It outlives the screens, because each screen has its own BookmarkActions.
 */
class HomeRemovals {
  private owners = new Map<string, RemovalRecord>();
  private listeners = new Set<() => void>();
  of = (owner?: string): RemovalRecord => (owner && this.owners.get(owner)) || NOTHING;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  record(owner: string, id: string, reach?: RemovalReach) {
    const entries = this.of(owner);
    if (entries.get(id)?.reach === reach) return;
    const next = new Map(entries);
    if (reach) { next.set(id, { reach, sequence: nextReadingSequence() }); removeFromHomeFeedCache(owner, id, reach); }
    else next.delete(id);
    this.publish(owner, next);
  }
  /** Takes the state a server reply carries, so an inverse write clears the entry. */
  follow = (bookmark: ReadingState) => this.record(bookmark.userId, bookmark.id, removalReach(bookmark));
  /** A rebuild's rows already account for writes that finished before its read began. */
  rebuilt(owner: string, readSequence: number, kept: ReadonlySet<string>) {
    const entries = this.of(owner);
    const next = new Map([...entries].filter(([id, entry]) => kept.has(id) || entry.sequence > readSequence));
    if (next.size !== entries.size) this.publish(owner, next);
  }
  /** Forgets every owner but the one now signed in. */
  clear(owner?: string) {
    for (const id of this.owners.keys()) if (id !== owner) this.owners.delete(id);
    this.listeners.forEach(listener => listener());
  }
  private publish(owner: string, entries: RemovalRecord) {
    this.owners.set(owner, entries);
    this.listeners.forEach(listener => listener());
  }
}
export const homeRemovals = new HomeRemovals();
