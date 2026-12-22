import { Image } from "react-native";
import { BookmarkFromJSON, FeedItemFromJSON, HomeSectionFromJSON, type HomeSection } from "@cosmic-dolphin/api-client";
import type { Capture } from "@/contexts/CaptureContext";
import type { HomeEdition } from "@/hooks/useHomeFeed";
import { nativeBookmark } from "@/lib/mobile-api";
import rowCases from "./home-row-cases.json";
import stories from "./home-stream.json";

/** The approved prototype's sample stories as API payloads. State names match its scenarios. */
interface Story {
  id: string; title: string; url: string; site: string; minutes: number; kind: string;
  lead?: { headline: string; opener: string }; text?: string; topic?: string; image?: string;
  via?: string; action?: string; likes?: number; liked?: boolean; comments?: number; public?: boolean; read?: boolean; readingTime?: number;
}
interface Overrides { noPair?: string[]; brokenImage?: string[] }

export const NOW = new Date("2026-12-20T12:00:00Z");
export const OWNER = "fixture-reader";
const byId = new Map((stories as Story[]).map(story => [story.id, story]));
const local: Record<string, number> = {
  earthrise: require("../assets/images/header-starfield.webp"),
  grid: require("../assets/images/brand-gradient.png"),
  blocks: require("../assets/images/splash-brand-dark.png"),
};
const imageOf = ({ id, image }: Story) => image === "local" ? Image.resolveAssetSource(local[id]).uri : image;

function payload(id: string, { noPair = [], brokenImage = [] }: Overrides) {
  if (id === "digest") return rowCases.digest.item;
  const story = byId.get(id)!;
  const at = new Date(NOW.getTime() - story.minutes * 60000).toISOString();
  return {
    type: story.via ? story.action === "reshared" ? "reshare" : "followed_save" : "own_save",
    actor: story.via ? { id: story.via, handle: story.via.split(" ")[0].toLowerCase(), name: story.via } : undefined,
    lead: noPair.includes(id) ? undefined : story.lead,
    image: brokenImage.includes(id) ? "https://missing.invalid/hero.jpg" : imageOf(story),
    bookmark: {
      id, userId: OWNER, title: story.title, sourceUrl: story.url, createdAt: at, updatedAt: at,
      processingStatus: story.kind === "failed" ? "failed" : "completed", isPrivateLink: story.kind === "private", readAt: story.read ? at : undefined, isRead: !!story.read,
      isPublic: !!story.public, shareSlug: story.public ? id : undefined, cosmicTags: story.topic ? [story.topic.toLowerCase()] : [],
      cosmicBriefSummary: story.kind === "cosmic" ? story.text : undefined,
      likeCount: story.likes ?? 0, isLikedByCurrentUser: story.liked ?? false, commentCount: story.comments ?? 0,
      metadata: { readingTime: story.readingTime, openGraph: { site_name: story.site, description: story.kind === "publisher" ? story.text : undefined } },
    },
  };
}
const stream = (ids: string[], overrides: Overrides = {}) => ids.map(id => FeedItemFromJSON(payload(id, overrides)));
const recent = (ids: string[], overrides: Overrides = {}) => HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: ids.map(id => payload(id, overrides)) });
const topic = (title: string, matchingCount: number, ids: string[], overrides: Overrides = {}) =>
  HomeSectionFromJSON({ kind: "topic", title, topic: title.toLowerCase(), matchingCount, items: ids.map(id => payload(id, overrides)) });
const edition = (items: ReturnType<typeof stream>, sections: HomeSection[]): HomeEdition => ({ pages: [items], sections, retained: new Set() });

const LIBRARY = ["earthrise", "m0", "m1", "m2", "m3", "m4", "blocks", "m5", "m6", "m7", "m8", "m9", "m10", "m11", "m12", "m13", "m14"];
const RANKED = ["grid", "bk_8f2a", "digest", "own-multi", "video", "bk_3e77", "reshared", "publisher", "followed-single", "own-public", "legacy", "uncertain", ...LIBRARY];
const latest = LIBRARY.slice(0, 5);
const memory = (overrides?: Overrides) => topic("AI Memory", 8, ["blocks", "m5", "m6", "m7", "m8", "m9"], overrides);
const engineering = () => topic("Software Engineering", 7, ["m4", "m10", "m11", "m12", "m13", "m14"]);
const populated = edition(stream(RANKED), [recent(latest), memory(), engineering()]);
const none = edition([], []);

function capture(id: string, title: string, status: Capture["status"], processingStatus?: "processing" | "completed"): Capture {
  const url = `https://every.to/p/${id}`;
  return {
    id, status, entry: { id, url, title, userId: OWNER, queuedAt: NOW.toISOString(), captureSource: "save_sheet", capturePlatform: "unknown", attempts: 1, failure: status === "failed" ? "retry" : undefined },
    bookmark: processingStatus && nativeBookmark(BookmarkFromJSON({ id, userId: OWNER, title, sourceUrl: url, createdAt: NOW, updatedAt: NOW, processingStatus })),
  };
}
/** In progress: two with a hero, one without and with no reading time. Two also leave the newest, and the video leaves the stories. */
const resume = ([["video", 80, 12], ["m2", 35], ["earthrise", 22, 9]] as const).map(([id, percent, readingTime]) => {
  const { bookmark, lead, image } = FeedItemFromJSON(payload(id, {}));
  return { bookmark: { ...bookmark!, metadata: { ...bookmark!.metadata, readingTime } }, lead, image, progress: { bookmarkId: id, percent, updatedAt: NOW } };
});

export interface HomeState {
  edition: HomeEdition; resume?: typeof resume; captures?: Capture[];
  loading?: boolean; offline?: boolean; hasMore?: boolean; error?: string; firstSave?: boolean;
}
const NO_PAIR = { noPair: ["m0", "own-multi", "bk_8f2a", "reshared", "legacy", "uncertain"] };
export const homeStates: Record<string, HomeState> = {
  populated: { edition: populated, resume },
  "no-progress": { edition: populated },
  saving: { edition: populated, captures: [capture("the-memory-budget", "The memory budget", "saved", "processing"), capture("finished", "How to pick a memory store", "saved", "completed")] },
  "capture-failed": { edition: populated, captures: [capture("the-memory-budget", "every.to/p/the-memory-budget", "failed")] },
  fallback: {
    edition: edition(stream(["grid", "no-text", "bk_3e77", "publisher", "bk_8f2a", "own-multi", "legacy", "uncertain", "reshared", "video", ...LIBRARY], NO_PAIR),
      [recent(latest, NO_PAIR), memory(NO_PAIR), engineering()]),
  },
  failures: {
    edition: edition(stream(["failed", "grid", "private", "no-slug", "bk_8f2a", "own-multi", "video", "reshared"], { brokenImage: ["grid"] }),
      [recent(["failed-recent", "private-recent", "earthrise", "m0", "m1"], { brokenImage: ["earthrise"] }), memory()]),
  },
  few: { edition: edition(stream(["grid", "bk_8f2a", "own-multi", "video"]), [recent(latest)]) },
  muted: { edition: edition(stream(RANKED.filter(id => byId.get(id)?.topic !== "AI Memory")), [recent(latest), engineering()]) },
  sections: { edition: edition(stream(RANKED), []) },
  "caught-up": { edition: edition([], [recent(latest)]) },
  first: { edition: none, firstSave: true },
  loading: { edition: none, loading: true },
  error: { edition: populated, hasMore: true, error: "The next reading lists could not be loaded. Try again." },
  "first-error": { edition: none, error: "Some reading suggestions could not be loaded. Pull to refresh or try again." },
  offline: { edition: populated, offline: true },
  account: { edition: edition(stream(["short-source", "long-title", "no-text"]), [recent(["short-source"])]) },
  "row-cases": { edition: edition([...rowCases.rows.map(row => row.item), rowCases.digest.item].map(FeedItemFromJSON), []) },
};
export const storyTitle = (id: string) => byId.get(id)?.title ?? id;
