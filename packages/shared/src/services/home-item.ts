import type { Bookmark as BookmarkRow } from "../database/schema";
import type { FeedItem, FeedItemType, HomeLead } from "../types";
import type { FeedRepository } from "../repositories/feed.repository";
import { SUMMARY_LIMITS } from "./bookmark.processor.prompt";
import { mapDatabaseRowToBookmark, stripPrivateCaptureFields } from "./bookmark.service";

/** Home's generated copy and hero image - docs/specs/2026-12-20-home-feed.md §8.4. */

/** Every feed item but a digest is one save. */
export type BookmarkItemType = Exclude<FeedItemType, "digest">;

/** What `scraped_url_contents.images` holds for one save. */
export type PageImages = { url: string }[] | null | undefined;

/**
 * The model sometimes closes its last field with stray code, as in "to its goal.](#)" or "to its goal.|".
 * It always follows a finished sentence, so a bracket the sentence itself opened is left alone.
 */
function withoutStrayCode(text: string): string {
  return text.replace(/(?<=[.!?]["'”’]?)(?:["'],|[^\s\p{L}\p{N}\p{Pd}"'“”‘’.!?…/(])\S*$/u, (tail, at: number) =>
    text.slice(0, at).includes("(") ? tail : ""
  );
}

/** Both halves whole, plain and within their caps, or null. An over-long half is refused, never cut. */
export function parseHomeLead(raw: { headline?: string; opener?: string }): HomeLead | null {
  const headline = raw.headline?.trim() ?? "";
  const opener = withoutStrayCode(raw.opener?.trim() ?? "");
  const fits = (text: string, cap: number) => text !== "" && !/(…|\.\.\.)$|[[\]{}]|<\/?[a-z]/i.test(text) && [...text].length <= cap;
  return fits(headline, SUMMARY_LIMITS.headline.cap) && fits(opener, SUMMARY_LIMITS.opener.cap)
    ? { headline, opener }
    : null;
}

export function heroImage(row: BookmarkRow, images: PageImages): string | undefined {
  const candidate = heroCandidate(row);
  if (!candidate) return undefined;
  return !candidate.needsPage || images?.some((image) => image.url === candidate.url) ? candidate.url : undefined;
}

/** One lookup for a whole response. A failed one costs the cards their heroes, not the page. */
export async function findHeroPages(
  repository: Pick<FeedRepository, "findPageImages">,
  rows: BookmarkRow[]
): Promise<Map<string, PageImages>> {
  const ids = rows.filter((row) => heroCandidate(row)?.needsPage).map((row) => row.id);
  if (ids.length === 0) return new Map();
  try {
    return await repository.findPageImages(ids);
  } catch (error) {
    console.error("Home hero lookup failed", { error: error instanceof Error ? error.message : String(error) });
    return new Map();
  }
}

/** A ranked or shelved save as a Home card. */
export function toHomeFeedItem(type: BookmarkItemType, row: BookmarkRow, images: PageImages): FeedItem {
  const bookmark = mapDatabaseRowToBookmark(row);
  return {
    type,
    bookmark: type === "followed_save" || type === "reshare" ? stripPrivateCaptureFields(bookmark) : bookmark,
    ...homeCard(row, images),
  };
}

/** What makes a save a Home card: its generated copy and hero, each only when it has one. */
export function homeCard(row: BookmarkRow, images: PageImages): { lead?: HomeLead; image?: string } {
  const lead = homeLead(row);
  const image = heroImage(row, images);
  return { ...(lead ? { lead } : {}), ...(image ? { image } : {}) };
}

function isReady(row: BookmarkRow): boolean {
  return row.processing_status === "completed" && !row.processing_failure_code && !row.is_private_link;
}

function homeLead(row: BookmarkRow): HomeLead | undefined {
  if (!isReady(row) || !row.home_headline || !row.home_opener) return undefined;
  const ownerTitle = row.metadata?.titleOrigin === "owner" ? row.title?.trim() : undefined;
  return { headline: ownerTitle || row.home_headline, opener: row.home_opener };
}

function heroCandidate(row: BookmarkRow): { url: string; needsPage: boolean } | undefined {
  const openGraph = row.metadata?.openGraph;
  const url = parseUrl(openGraph?.image);
  if (!isReady(row) || url?.protocol !== "https:") return undefined;
  if (openGraph?.site_name === "YouTube" && url.hostname === "i.ytimg.com") return { url: url.href, needsPage: false };
  if (parseUrl(openGraph?.favicon)?.href === url.href) return undefined;
  return { url: url.href, needsPage: true };
}

function parseUrl(value: string | undefined): URL | undefined {
  return value && URL.canParse(value) ? new URL(value) : undefined;
}
