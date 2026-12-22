import { ContinueReadingItemFromJSON, FeedItemFromJSON, HomeSectionFromJSON } from "@cosmic-dolphin/api-client";

import { toHomeEntries, toHomeResume, toHomeSections } from "@/components/feed/home-data";
import rowCases from "../../../../mobile/dev/home-row-cases.json";
import stories from "./stream-stories.json";

/**
 * The approved prototype's sample stories as API payloads, so the gallery and
 * docs/specs/2026-12-20-home-feed/prototype.html can be compared side by side.
 */

interface Story {
  id: string;
  title: string;
  url: string;
  site: string;
  minutes: number;
  kind: string;
  headline?: string;
  opener?: string;
  text?: string;
  topic?: string;
  via?: string;
  action?: string;
  image?: string;
  likes?: number;
  liked?: boolean;
  comments?: number;
  public?: boolean;
  reading?: number;
  read?: boolean;
}

const NOW = new Date("2026-12-20T12:00:00Z");
const byId = new Map((stories as Story[]).map((story) => [story.id, story]));

export interface StoryOverrides {
  /** Stories whose generated pair is missing. */
  plain?: string[];
  /** Stories whose image address does not load. */
  brokenImage?: string[];
}

function payload(id: string, { plain = [], brokenImage = [] }: StoryOverrides) {
  const story = byId.get(id)!;
  const paired = story.headline !== undefined && !plain.includes(id);
  const at = new Date(NOW.getTime() - story.minutes * 60_000).toISOString();
  return {
    type: story.via ? (story.action === "reshared" ? "reshare" : "followed_save") : "own_save",
    bookmark: {
      id,
      userId: "fixture-reader",
      title: story.title,
      sourceUrl: story.url,
      createdAt: at,
      updatedAt: at,
      processingStatus: story.kind === "failed" ? "failed" : "completed",
      isPrivateLink: story.kind === "private",
      isRead: story.read,
      isPublic: Boolean(story.public),
      shareSlug: story.public ? id : undefined,
      cosmicBriefSummary: story.kind === "cosmic" ? story.text : undefined,
      cosmicTags: story.topic ? [story.topic.toLowerCase()] : [],
      likeCount: story.likes ?? 0,
      isLikedByCurrentUser: story.liked ?? false,
      commentCount: story.comments ?? 0,
      metadata: { readingTime: story.reading, openGraph: { site_name: story.site, description: story.kind === "publisher" ? story.text : undefined } },
    },
    ...(story.via ? { actor: { id: story.via, handle: story.via.split(" ")[0].toLowerCase(), name: story.via } } : {}),
    ...(paired ? { lead: { headline: story.headline, opener: story.opener } } : {}),
    ...(story.image ? { image: brokenImage.includes(id) ? "/reading/missing.webp" : story.image } : {}),
  };
}

export function streamEntries(ids: string[], overrides: StoryOverrides = {}) {
  return toHomeEntries(ids.map((id) => FeedItemFromJSON(id === "digest" ? rowCases.digest.item : payload(id, overrides))), NOW);
}

export function recentShelf(ids: string[], overrides: StoryOverrides = {}) {
  return HomeSectionFromJSON({ kind: "recent_saves", title: "Your last saves", items: ids.map((id) => payload(id, overrides)) });
}

export function topicShelf(title: string, matchingCount: number, ids: string[], overrides: StoryOverrides = {}) {
  return HomeSectionFromJSON({ kind: "topic", title, topic: title.toLowerCase(), matchingCount, items: ids.map((id) => payload(id, overrides)) });
}

export function shelves(...sections: ReturnType<typeof recentShelf>[]) {
  return toHomeSections(sections, NOW);
}

/** Part-read saves as the continue-reading route returns them, then through the same adapter as the page. */
export function resumeCards(...saves: { id: string; percent: number }[]) {
  return toHomeResume(
    saves.map(({ id, percent }) => {
      const { bookmark, lead, image } = payload(id, {});
      return ContinueReadingItemFromJSON({ bookmark, lead, image, progress: { bookmarkId: id, percent, updatedAt: bookmark.updatedAt } });
    }),
    NOW,
  );
}
