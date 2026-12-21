import type { Bookmark as BookmarkRow } from "../database/schema";
import type { FeedItem, FeedItemType, HomeLead } from "../types";
import { mapDatabaseRowToBookmark, stripPrivateCaptureFields } from "./bookmark.service";

/** Home's generated copy and hero image - docs/specs/2026-12-20-home-feed.md §8.4. */

export const HOME_LEAD_LIMITS = {
  headline: { target: 60, cap: 80 },
  opener: { target: 140, cap: 160 },
} as const;

/** What `scraped_url_contents.images` holds for one save. */
export type PageImages = { url: string }[] | null | undefined;

/** Both halves within their caps, or null. An over-long half is refused, never cut. */
export function parseHomeLead(raw: { headline?: string; opener?: string }): HomeLead | null {
  const headline = raw.headline?.trim() ?? "";
  const opener = raw.opener?.trim() ?? "";
  const fits = (text: string, cap: number) => text !== "" && [...text].length <= cap;
  return fits(headline, HOME_LEAD_LIMITS.headline.cap) && fits(opener, HOME_LEAD_LIMITS.opener.cap)
    ? { headline, opener }
    : null;
}

export function heroImage(row: BookmarkRow, images: PageImages): string | undefined {
  const candidate = heroCandidate(row);
  if (!candidate) return undefined;
  return !candidate.needsPage || images?.some((image) => image.url === candidate.url) ? candidate.url : undefined;
}

/** The saves whose hero depends on the images stored with their page. */
export function heroLookupIds(rows: BookmarkRow[]): string[] {
  return rows.filter((row) => heroCandidate(row)?.needsPage).map((row) => row.id);
}

/** A ranked or shelved save as a Home card. No other mapper sends `lead` or `image`. */
export function toHomeFeedItem(type: Exclude<FeedItemType, "digest">, row: BookmarkRow, images: PageImages): FeedItem {
  const bookmark = mapDatabaseRowToBookmark(row);
  const lead = homeLead(row);
  const image = heroImage(row, images);
  return {
    type,
    bookmark: type === "followed_save" || type === "reshare" ? stripPrivateCaptureFields(bookmark) : bookmark,
    ...(lead ? { lead } : {}),
    ...(image ? { image } : {}),
  };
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
