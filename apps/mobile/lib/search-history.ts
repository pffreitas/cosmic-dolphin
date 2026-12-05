import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SearchIntentV2, SearchScopeV2 } from "@cosmic-dolphin/api-client";

export const globalSearchScope = (): SearchScopeV2 => ({
  readStatus: "all",
  dateRange: "any",
  archive: "all",
});
export function normalizeSearchQuery(query: string) {
  return query.normalize("NFC").trim().replace(/\s+/gu, " ");
}
export function validSearchIntent(value: unknown): value is SearchIntentV2 {
  const v = value as SearchIntentV2;
  const s = v?.scope;
  return (
    typeof v?.query === "string" &&
    !!normalizeSearchQuery(v.query) &&
    Array.from(v.query).length <= 500 &&
    new TextEncoder().encode(v.query).length <= 2000 &&
    !!s &&
    ["all", "read", "unread"].includes(s.readStatus) &&
    ["any", "week", "month", "year"].includes(s.dateRange) &&
    ["all", "active", "archived"].includes(s.archive) &&
    (s.tag === undefined ||
      (typeof s.tag === "string" &&
        !!s.tag &&
        Array.from(s.tag).length <= 128 &&
        new TextEncoder().encode(s.tag).length <= 512)) &&
    (s.collectionId === undefined ||
      (typeof s.collectionId === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          s.collectionId,
        )))
  );
}
export function intentKey(intent: SearchIntentV2) {
  const s = intent.scope;
  return JSON.stringify([
    normalizeSearchQuery(intent.query),
    s.collectionId ?? null,
    s.tag ?? null,
    s.readStatus,
    s.dateRange,
    s.archive,
  ]);
}
export interface SearchRecent {
  intent: SearchIntentV2;
  committedAt: string;
}
interface Lane {
  tail: Promise<unknown>;
  generation: number;
  quarantined: boolean;
}
const lanes = new Map<string, Lane>();
const key = (owner: string) => `search-history:v1:${owner}`;
const marker = (owner: string) => `${key(owner)}:pending-purge`;
function lane(owner: string) {
  if (!lanes.has(owner))
    lanes.set(owner, {
      tail: Promise.resolve(),
      generation: 0,
      quarantined: false,
    });
  return lanes.get(owner)!;
}
function serial<T>(owner: string, work: () => Promise<T>): Promise<T> {
  const state = lane(owner);
  const result = state.tail.catch(() => {}).then(work);
  state.tail = result.catch(() => {});
  return result;
}
async function read(owner: string): Promise<SearchRecent[]> {
  const value = await AsyncStorage.getItem(key(owner));
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (
      parsed.version !== 1 ||
      parsed.ownerId !== owner ||
      !Array.isArray(parsed.records)
    )
      return [];
    const now = Date.now();
    const seen = new Set<string>();
    return parsed.records
      .filter((r: SearchRecent) => {
        if (!validSearchIntent(r?.intent)) return false;
        const t = Date.parse(r.committedAt);
        if (!Number.isFinite(t) || t > now || now - t > 30 * 86400000)
          return false;
        return true;
      })
      .sort(
        (a: SearchRecent, b: SearchRecent) =>
          Date.parse(b.committedAt) - Date.parse(a.committedAt),
      )
      .filter((r: SearchRecent) => {
        const id = intentKey(r.intent);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .slice(0, 10);
  } catch {
    return [];
  }
}
async function write(owner: string, records: SearchRecent[]) {
  await AsyncStorage.setItem(
    key(owner),
    JSON.stringify({ version: 1, ownerId: owner, records }),
  );
}
export const searchHistory = {
  load(owner: string, current: () => boolean = () => true) {
    const generation = lane(owner).generation;
    return serial(owner, async () => {
      if (generation !== lane(owner).generation || !current()) return [];
      const pending = await AsyncStorage.getItem(marker(owner));
      if (generation !== lane(owner).generation || !current()) return [];
      if (pending) lane(owner).quarantined = true;
      if (lane(owner).quarantined) throw new Error("HISTORY_PURGE_FAILED");
      const records = await read(owner);
      return generation === lane(owner).generation && current() ? records : [];
    });
  },
  commit(owner: string, intent: SearchIntentV2, current: () => boolean) {
    const generation = lane(owner).generation;
    return serial(owner, async () => {
      if (
        !current() ||
        lane(owner).quarantined ||
        generation !== lane(owner).generation
      )
        return;
      const records = await read(owner);
      if (
        !current() ||
        lane(owner).quarantined ||
        generation !== lane(owner).generation
      )
        return;
      await write(
        owner,
        [
          { intent, committedAt: new Date().toISOString() },
          ...records.filter((r) => intentKey(r.intent) !== intentKey(intent)),
        ].slice(0, 10),
      );
    });
  },
  remove(owner: string, intent?: SearchIntentV2) {
    const state = lane(owner);
    const generation = ++state.generation;
    state.quarantined = true;
    return serial(owner, async () => {
      await AsyncStorage.setItem(marker(owner), "1").catch(() => {});
      try {
        const records = intent
          ? (await read(owner)).filter(
              (r) => intentKey(r.intent) !== intentKey(intent),
            )
          : [];
        await write(owner, records);
        if (generation === state.generation) {
          await AsyncStorage.removeItem(marker(owner));
          if (generation === state.generation) state.quarantined = false;
        }
      } catch {
        await AsyncStorage.setItem(marker(owner), "1").catch(() => {});
        throw new Error("HISTORY_PURGE_FAILED");
      }
    });
  },
  purge(owner: string) {
    const state = lane(owner);
    const generation = ++state.generation;
    state.quarantined = true;
    return serial(owner, async () => {
      await AsyncStorage.setItem(marker(owner), "1");
      await AsyncStorage.removeItem(key(owner));
      if (generation === state.generation) {
        await AsyncStorage.removeItem(marker(owner));
        if (generation === state.generation) state.quarantined = false;
      }
    });
  },
  quarantined(owner: string) {
    return lane(owner).quarantined;
  },
};
