import AsyncStorage from "@react-native-async-storage/async-storage";
import { FeedItemFromJSON, ContinueReadingItemFromJSON, HomeSectionFromJSON,
  type BookmarkLibraryCounts, type ContinueReadingItem, type FeedItem, type HomeSection } from "@cosmic-dolphin/api-client";
import type { RemovalReach } from "@/components/web-home/placement";
export interface HomeFeedCache {
  userId: string;
  items: FeedItem[];
  resume: ContinueReadingItem[];
  sections: HomeSection[];
  counts?: BookmarkLibraryCounts;
  cursor?: string;
}
const key = (userId: string) => `home-feed:v1:${userId}:for_you`;
let writing: Promise<unknown> = Promise.resolve();
const queued = (job: () => Promise<unknown>) => { writing = writing.then(job).catch(() => {}); };
export async function readHomeFeedCache(userId: string): Promise<HomeFeedCache | undefined> {
  try {
    const stored = await AsyncStorage.getItem(key(userId));
    if (!stored) return;
    const value = JSON.parse(stored);
    if (value.userId !== userId || !Array.isArray(value.items) || !Array.isArray(value.resume)) return;
    return { ...value, items: value.items.map(FeedItemFromJSON),
      resume: value.resume.map(ContinueReadingItemFromJSON),
      sections: Array.isArray(value.sections) ? value.sections.map(HomeSectionFromJSON) : [] };
  } catch { return; }
}
export async function writeHomeFeedCache(value: HomeFeedCache) {
  queued(() => AsyncStorage.setItem(key(value.userId), JSON.stringify(value)));
  await writing;
}
/** Keeps a removed save out of the Home that opens offline. */
export function removeFromHomeFeedCache(userId: string, id: string, reach: RemovalReach) {
  const without = (items: FeedItem[]) => items.filter(item => item.bookmark?.id !== id);
  queued(async () => {
    const cached = await readHomeFeedCache(userId);
    if (!cached) return;
    await AsyncStorage.setItem(key(userId), JSON.stringify({ ...cached, items: without(cached.items),
      resume: reach === "everywhere" ? cached.resume.filter(item => item.bookmark.id !== id) : cached.resume,
      sections: reach === "everywhere" ? cached.sections.map(section => ({ ...section, items: without(section.items) })) : cached.sections }));
  });
}
