import type { SearchIntentV2 } from "@cosmic-dolphin/api-client";
import { canonicalIntent, intentKey, isIntent } from "./intent";

export interface RecentSearch {
  intent: SearchIntentV2;
  committedAt: string;
}
export interface HistoryStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}
export class SearchHistory {
  private tail: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private quarantined = false;
  private pending?: { kind: "purge" | "clear" | "remove"; key?: string };
  readonly key: string;
  constructor(
    readonly ownerId: string,
    private storage: HistoryStorage,
    private now = () => Date.now(),
  ) {
    this.key = `search-history:v1:${ownerId}`;
  }
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.tail.then(work);
    this.tail = next.catch(() => undefined);
    return next;
  }
  private parse(raw: string | null): RecentSearch[] {
    try {
      const value = JSON.parse(raw ?? "null");
      if (
        value?.version !== 1 ||
        value.ownerId !== this.ownerId ||
        !Array.isArray(value.records)
      )
        return [];
      const seen = new Set<string>();
      return value.records
        .filter((r: RecentSearch) => {
          if (!isIntent(r?.intent) || typeof r.committedAt !== "string")
            return false;
          const age = this.now() - Date.parse(r.committedAt),
            key = intentKey(r.intent);
          if (
            !Number.isFinite(age) ||
            age < 0 ||
            age >= 30 * 86400000 ||
            seen.has(key)
          )
            return false;
          seen.add(key);
          return true;
        })
        .slice(0, 10)
        .map((r: RecentSearch) => ({
          intent: canonicalIntent(r.intent),
          committedAt: r.committedAt,
        }));
    } catch {
      return [];
    }
  }
  read(): Promise<RecentSearch[]> {
    const generation = this.generation;
    return this.queue(async () => {
      if (
        this.quarantined ||
        (await this.storage.getItem(`${this.key}:pending-purge`))
      ) {
        this.quarantined = true;
        this.pending ??= { kind: "purge" };
        return [];
      }
      const records = this.parse(await this.storage.getItem(this.key));
      return generation === this.generation && !this.quarantined ? records : [];
    });
  }
  commit(intent: SearchIntentV2): Promise<void> {
    const generation = this.generation;
    return this.queue(async () => {
      if (
        generation !== this.generation ||
        this.quarantined ||
        !isIntent(intent)
      )
        return;
      const records = this.parse(await this.storage.getItem(this.key));
      if (generation !== this.generation || this.quarantined) return;
      await this.storage.setItem(
        this.key,
        JSON.stringify({
          version: 1,
          ownerId: this.ownerId,
          records: [
            {
              intent: canonicalIntent(intent),
              committedAt: new Date(this.now()).toISOString(),
            },
            ...records.filter((r) => intentKey(r.intent) !== intentKey(intent)),
          ].slice(0, 10),
        }),
      );
    });
  }
  delete(kind: "purge" | "clear" | "remove", key?: string): Promise<void> {
    const generation = ++this.generation;
    this.quarantined = true;
    this.pending = { kind, key };
    return this.queue(async () => {
      await this.storage.setItem(`${this.key}:pending-purge`, "1");
      if (kind === "remove") {
        const records = this.parse(await this.storage.getItem(this.key)).filter(
          (r) => intentKey(r.intent) !== key,
        );
        await this.storage.setItem(
          this.key,
          JSON.stringify({ version: 1, ownerId: this.ownerId, records }),
        );
      } else await this.storage.removeItem(this.key);
      await this.storage.removeItem(`${this.key}:pending-purge`);
      if (generation === this.generation) {
        this.quarantined = false;
        this.pending = undefined;
      }
    });
  }
  retry(): Promise<void> {
    return this.delete(this.pending?.kind ?? "purge", this.pending?.key);
  }
  get blocked() {
    return this.quarantined;
  }
}
