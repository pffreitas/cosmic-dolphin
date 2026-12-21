import type { Bookmark, Digest, FeedItem as ApiFeedItem, HomeSection } from "@cosmic-dolphin/api-client";

import { shareUrlForSlug } from "@/components/bookmark/detail/detail-data";
import { extractDomain, formatSavedAt } from "@/components/bookmark/library/row-data";
import type { ProcessingStep } from "@/components/ai/processing-steps";
import { previewBrief, type BriefPreview } from "./brief-preview";
import { pipelineSteps } from "./feed-data";


/** The one text a row shows, in the precedence the spec sets. */
export type HomeText =
  | { kind: "cosmic"; preview: BriefPreview }
  | { kind: "publisher"; preview: BriefPreview }
  | { kind: "processing" }
  | { kind: "failed" }
  | { kind: "private" }
  | { kind: "none" };

/** Heart truth from a read. `known: false` is a payload without viewer state. */
export type HomeLikeRead =
  | { known: false; count: number }
  | { known: true; liked: boolean; count: number };

export interface HomeSubject {
  type: "bookmark" | "digest";
  id: string;
}

export interface HomeBookmarkEntry {
  kind: "bookmark";
  /** `bookmark:${id}` — also the expansion and like key. */
  key: string;
  /** The exact persisted source URL, else the bookmark id. Two copies of one page share it. */
  identity: string;
  subject: HomeSubject;
  bookmarkId: string;
  title: string;
  /** Owner detail, or the encoded public slug. Absent: nothing public to open. */
  href?: string;
  /** The original page. `href` is set only for an http(s) `sourceUrl`. */
  source: { label: string; href?: string };
  savedAt: string;
  text: HomeText;
  actor?: { name: string; handle: string; avatarUrl?: string; href: string; action: "shared" | "reshared" };
  like: HomeLikeRead;
  commentCount: number;
  /** Only for a bookmark that is already public with a slug. */
  shareUrl?: string;
  own: boolean;
  /** Already in the reader's library before any press. */
  saved: boolean;
  /** Still in the pipeline: it belongs in Saving now, not the list. */
  processing: boolean;
  steps: ProcessingStep[];
  domain?: string;
  faviconUrl?: string;
  /** Feedback matching only; never rendered on a Home row. */
  tags: string[];
  muteTopic?: string;
  /** When this read was issued, if the client issued it. See `resolveHomeLike`. */
  readSeq?: number;
}

export interface HomeDigestSource {
  bookmarkId: string;
  title: string;
  domain: string;
  href: string;
}

export interface HomeDigestEntry {
  kind: "digest";
  key: string;
  identity: string;
  subject: HomeSubject;
  digestId: string;
  title: string;
  summary: string;
  keyPoints: { term?: string; text: string }[];
  sources: HomeDigestSource[];
  like: HomeLikeRead;
  readSeq?: number;
}

export type HomeEntry = HomeBookmarkEntry | HomeDigestEntry;

/** An http(s) link to the original page, or nothing for any other scheme. */
export function originalSourceHref(sourceUrl: string | undefined): string | undefined {
  if (!sourceUrl) return undefined;
  try {
    const parsed = new URL(sourceUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? sourceUrl : undefined;
  } catch {
    return undefined;
  }
}

function likeRead(count: number | undefined, liked: boolean | undefined): HomeLikeRead {
  return liked === undefined
    ? { known: false, count: count ?? 0 }
    : { known: true, liked, count: count ?? 0 };
}

function homeText(bookmark: Bookmark): HomeText {
  if (bookmark.processingStatus === "processing") return { kind: "processing" };
  if (bookmark.processingStatus === "failed") return { kind: "failed" };
  if (bookmark.isPrivateLink) return { kind: "private" };
  const brief = bookmark.cosmicBriefSummary?.trim();
  if (brief) return { kind: "cosmic", preview: previewBrief(brief) };
  const description = bookmark.metadata?.openGraph?.description?.trim();
  if (description) return { kind: "publisher", preview: previewBrief(description) };
  return { kind: "none" };
}

export function toHomeBookmarkEntry(
  item: ApiFeedItem & { bookmark: Bookmark },
  now: Date = new Date()
): HomeBookmarkEntry {
  const bookmark = item.bookmark;
  const own = item.type === "own_save" || item.type === "pending";
  const domain = extractDomain(bookmark.sourceUrl ?? "") || undefined;
  const tags = bookmark.cosmicTags ?? [];
  const published = bookmark.isPublic === true && Boolean(bookmark.shareSlug);
  const actor = item.actor;

  return {
    kind: "bookmark",
    key: `bookmark:${bookmark.id}`,
    identity: bookmark.sourceUrl || bookmark.id,
    subject: { type: "bookmark", id: bookmark.id },
    bookmarkId: bookmark.id,
    title: bookmark.title?.trim() || domain || "Untitled",
    href: own
      ? `/bookmarks/${bookmark.id}`
      : bookmark.shareSlug
        ? `/s/${encodeURIComponent(bookmark.shareSlug)}`
        : undefined,
    source: { label: domain || bookmark.sourceUrl || "", href: originalSourceHref(bookmark.sourceUrl) },
    savedAt: formatSavedAt(bookmark.createdAt, now),
    text: homeText(bookmark),
    actor: actor && !own
      ? {
          name: actor.name?.trim() || (actor.handle ? `@${actor.handle}` : "Someone"),
          handle: actor.handle,
          avatarUrl: actor.pictureUrl ?? undefined,
          href: `/u/${encodeURIComponent(actor.handle)}`,
          action: item.type === "reshare" ? "reshared" : "shared",
        }
      : undefined,
    like: likeRead(bookmark.likeCount, bookmark.isLikedByCurrentUser),
    commentCount: bookmark.commentCount ?? 0,
    shareUrl: published ? shareUrlForSlug(bookmark.shareSlug!) : undefined,
    own,
    saved: own,
    processing: item.type === "pending" || bookmark.processingStatus === "processing",
    steps: pipelineSteps(bookmark),
    domain,
    faviconUrl: bookmark.metadata?.openGraph?.favicon ?? undefined,
    tags,
    muteTopic: tags[0],
  };
}

export function toHomeDigestEntry(item: ApiFeedItem & { digest: Digest }): HomeDigestEntry {
  const digest = item.digest;
  return {
    kind: "digest",
    key: `digest:${digest.id}`,
    identity: `digest:${digest.id}`,
    subject: { type: "digest", id: digest.id },
    digestId: digest.id,
    title: digest.title,
    summary: digest.summary,
    keyPoints: (digest.keyPoints ?? []).map((point) => ({ term: point.term, text: point.text })),
    sources: (digest.sources ?? []).map((source) => ({
      bookmarkId: source.bookmarkId,
      title: source.title,
      domain: source.domain,
      href: `/bookmarks/${source.bookmarkId}`,
    })),
    like: likeRead(digest.likeCount, digest.isLikedByCurrentUser),
  };
}

/** A page of API items into Home entries, stamped with the read that produced them. */
export function toHomeEntries(
  items: ApiFeedItem[],
  now: Date = new Date(),
  readSeq?: number
): HomeEntry[] {
  const entries: HomeEntry[] = [];
  for (const item of items) {
    if (item.type === "digest" && item.digest) {
      entries.push({ ...toHomeDigestEntry(item as ApiFeedItem & { digest: Digest }), readSeq });
    } else if (item.bookmark) {
      entries.push({ ...toHomeBookmarkEntry(item as ApiFeedItem & { bookmark: Bookmark }, now), readSeq });
    }
  }
  return entries;
}

interface HomeSectionBase {
  /** Also the React key and the key of the shelf's scroll offset. */
  key: string;
  title: string;
  /** Never empty, and every entry has somewhere to open. */
  entries: HomeBookmarkEntry[];
}

export type HomeSectionEntry =
  | (HomeSectionBase & { kind: "recent_saves" })
  | (HomeSectionBase & { kind: "topic"; topic: string; matchingCount: number });

/** Server sections through the same adapter as the ranked rows. Unknown kinds are skipped. */
export function toHomeSections(sections: HomeSection[], now: Date = new Date(), readSeq?: number): HomeSectionEntry[] {
  return sections.flatMap((section): HomeSectionEntry[] => {
    const entries = toHomeEntries(section.items, now, readSeq).filter(
      (entry): entry is HomeBookmarkEntry => entry.kind === "bookmark" && entry.href !== undefined,
    );
    if (entries.length === 0) return [];
    if (section.kind === "recent_saves") return [{ kind: section.kind, key: section.kind, title: section.title, entries }];
    if (section.kind !== "topic" || !section.topic) return [];
    return [{
      kind: section.kind,
      key: `topic:${section.topic}`,
      title: section.title,
      topic: section.topic,
      matchingCount: section.matchingCount ?? entries.length,
      entries,
    }];
  });
}

/** One shelf above the ranked list. Clients render every kind the same way. */
export interface HomeShelfSection {
  kind: string;
  title: string;
  /** Never empty, and every entry has somewhere to open. */
  entries: HomeBookmarkEntry[];
}

/** Server sections into shelves, through the same adapter as the ranked rows. */
export function toHomeShelves(sections: HomeSection[], now: Date = new Date()): HomeShelfSection[] {
  return sections.flatMap((section) => {
    const entries = toHomeEntries(section.items, now).filter(
      (entry): entry is HomeBookmarkEntry => entry.kind === "bookmark" && entry.href !== undefined,
    );
    return entries.length > 0 ? [{ kind: section.kind, title: section.title, entries }] : [];
  });
}

export function dedupeHomeEntries(entries: HomeEntry[]): HomeEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.key)) return false;
    seen.add(entry.key);
    return true;
  });
}

/**
 * Saving now, then one list in displayed order.
 *
 * The first finished bookmark still moves ahead of anything ranked above it,
 * exactly as the old lead did, so server order D, B, C displays B, D, C. Only
 * the lead's separate rendering is gone.
 */
export function homeRows(entries: HomeEntry[]): { saving: HomeBookmarkEntry[]; rows: HomeEntry[] } {
  const saving: HomeBookmarkEntry[] = [];
  const rest: HomeEntry[] = [];
  let first: HomeBookmarkEntry | undefined;
  for (const entry of entries) {
    if (entry.kind === "bookmark" && entry.processing) saving.push(entry);
    else if (!first && entry.kind === "bookmark") first = entry;
    else rest.push(entry);
  }
  return { saving, rows: first ? [first, ...rest] : rest };
}
