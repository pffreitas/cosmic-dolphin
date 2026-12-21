import type { FeedItem, FeedScope } from "@cosmic-dolphin/api-client";
import { previewBrief, type BriefPreview } from "./brief-preview";

export const HOME_SCOPES: { value: FeedScope; label: string }[] = [
  { value: "for_you", label: "For you" }, { value: "following", label: "Following" }, { value: "unread", label: "Unread" },
];
export function scopeCopy(scope: FeedScope) {
  return scope === "following" ? "From people you follow, ranked for what you're likely to finish"
    : scope === "unread" ? "Your unread saves, newest first" : "Ranked for what you're likely to finish";
}
export function greeting(date: Date, name?: string) {
  const hour = date.getHours();
  const hello = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening";
  const first = name?.trim().replace(/^@/, "").split(/\s+/)[0];
  return first ? `${hello}, ${first}` : hello;
}
export function domainFor(url?: string) {
  try { return new URL(url!).hostname.replace(/^www\./, ""); } catch { return url ?? ""; }
}
export function relativeTime(date?: Date | string, now = new Date()) {
  if (!date) return undefined;
  const value = new Date(date).getTime();
  if (!Number.isFinite(value)) return undefined;
  const days = Math.floor(Math.max(0, now.getTime() - value) / 86400000);
  if (days >= 365) return `${Math.floor(days / 365)}y ago`;
  if (days >= 7) return `${Math.floor(days / 7)}w ago`;
  if (days > 0) return `${days}d ago`;
  const minutes = Math.floor(Math.max(0, now.getTime() - value) / 60000);
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
}
export function identitySlot(seed: string) {
  let h = 0x811c9dc5;
  for (const char of seed.trim().toLowerCase().replace(/^www\./, "")) { h ^= char.codePointAt(0) ?? 0; h = Math.imul(h, 0x01000193); }
  return (h >>> 0) % 5 + 1;
}
/** `bookmark:${id}` or `digest:${id}`: the row, expansion and heart key. */
export function homeKey(item: FeedItem) {
  return item.bookmark ? `bookmark:${item.bookmark.id}` : item.digest ? `digest:${item.digest.id}` : undefined;
}

/**
 * Saving now, then one list in displayed order. The first finished bookmark
 * still moves ahead of anything ranked above it (D, B, C shows B, D, C); only
 * the lead's separate rendering is gone.
 */
export function homeList(items: FeedItem[]) {
  const saving: FeedItem[] = [], rest: FeedItem[] = [];
  let first: FeedItem | undefined;
  const seen = new Set<string>();
  for (const item of items) {
    const key = homeKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (item.type === "pending" || item.bookmark?.processingStatus === "processing") saving.push(item);
    else if (!first && item.bookmark) first = item;
    else rest.push(item);
  }
  return { saving, rows: first ? [first, ...rest] : rest };
}

export type HomeText =
  | { kind: "cosmic" | "publisher"; preview: BriefPreview }
  | { kind: "processing" | "failed" | "private" | "none" };

export type HomeLikeRead = { known: false; count: number } | { known: true; liked: boolean; count: number };

/** A Home story or tile: docs/specs/2026-12-20-home-feed.md §8.4. */
export interface HomeRow {
  key: string;
  /** The generated headline when the server sent a pair, else the stored title. */
  title: string;
  /** The pair's second half. Without it the card shows `text`'s preview. */
  opener?: string;
  /** The server's hero. The client never picks another one. */
  image?: string;
  source: { label: string; url?: string };
  age?: string;
  text: HomeText;
  actor?: { name: string; handle: string; pictureUrl?: string; action: "shared" | "reshared" };
  like: HomeLikeRead;
  commentCount: number;
  own: boolean;
  /** Owner detail, the public slug, or nothing public to open. */
  opens: "owner" | "public" | "unavailable";
  shareUrl?: string;
}

/** An http(s) URL for the original page, or nothing for any other scheme. */
export function originalUrl(url?: string) {
  try { return url && ["https:", "http:"].includes(new URL(url).protocol) ? url : undefined; } catch { return undefined; }
}

export function homeRow(item: FeedItem, now?: Date): HomeRow | undefined {
  const bookmark = item.bookmark;
  if (!bookmark) return undefined;
  const own = item.type === "own_save" || item.type === "pending";
  const domain = domainFor(bookmark.sourceUrl);
  const brief = bookmark.cosmicBriefSummary?.trim();
  const description = bookmark.metadata?.openGraph?.description?.trim();
  const text: HomeText = bookmark.processingStatus === "processing" ? { kind: "processing" }
    : bookmark.processingStatus === "failed" ? { kind: "failed" }
      : bookmark.isPrivateLink ? { kind: "private" }
        : brief ? { kind: "cosmic", preview: previewBrief(brief) }
          : description ? { kind: "publisher", preview: previewBrief(description) } : { kind: "none" };
  const actor = item.actor && !own ? { name: item.actor.name?.trim() || `@${item.actor.handle}`, handle: item.actor.handle, pictureUrl: item.actor.pictureUrl, action: item.type === "reshare" ? "reshared" as const : "shared" as const } : undefined;
  return {
    key: `bookmark:${bookmark.id}`,
    title: item.lead?.headline || bookmark.title?.trim() || domain || "Untitled",
    opener: item.lead?.opener,
    image: item.image,
    source: { label: bookmark.metadata?.openGraph?.siteName?.trim() || domain || bookmark.sourceUrl, url: originalUrl(bookmark.sourceUrl) },
    age: relativeTime(bookmark.createdAt, now),
    text, actor, own,
    like: bookmark.isLikedByCurrentUser === undefined ? { known: false, count: bookmark.likeCount ?? 0 } : { known: true, liked: bookmark.isLikedByCurrentUser, count: bookmark.likeCount ?? 0 },
    commentCount: bookmark.commentCount ?? 0,
    opens: own ? "owner" : bookmark.shareSlug ? "public" : "unavailable",
    shareUrl: bookmark.isPublic && bookmark.shareSlug ? `${process.env.EXPO_PUBLIC_SITE_URL || "https://cosmic-dolphin.com"}/s/${encodeURIComponent(bookmark.shareSlug)}` : undefined,
  };
}

export interface HomeLikeRecord {
  pending?: { opId: number; generation: number; liked: boolean; count: number; base: { liked: boolean; count: number } };
  confirmed?: { liked: boolean; count: number; seq: number };
}
export type HomeHeart = { known: false; count: number } | { known: true; liked: boolean; count: number; pending: boolean };

/** A pending write wins over every read; a reply wins over any read not known to be newer. */
export function resolveHeart(read: HomeLikeRead, readSeq: number | undefined, record?: HomeLikeRecord, generation = 0): HomeHeart {
  if (record?.pending && record.pending.generation !== generation) return read.known ? { ...read, pending: true } : read;
  if (record?.pending) return { known: true, liked: record.pending.liked, count: record.pending.count, pending: true };
  if (record?.confirmed && !(readSeq !== undefined && readSeq > record.confirmed.seq)) return { known: true, ...record.confirmed, pending: false };
  return read.known ? { ...read, pending: false } : read;
}

export function socialCount(count: number) {
  if (count < 1000) return String(count);
  const n = count < 1000000 ? count / 1000 : count / 1000000;
  return (n >= 100 ? String(Math.round(n)) : n.toFixed(1)).replace(/\.0$/, "") + (count < 1000000 ? "k" : "m");
}

/** Web capture field behavior: a bare domain is a save; other words remain a search. */
export function captureUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith("//") ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return ["https:", "http:"].includes(parsed.protocol) && parsed.hostname.includes(".") ? candidate : null;
  } catch { return null; }
}

export function updatedAt(date: Date | string | undefined, now: Date) {
  if (!date) return undefined;
  const ms = new Date(date).getTime();
  if (!Number.isFinite(ms)) return undefined;
  const minutes = Math.floor(Math.max(0, now.getTime() - ms) / 60000);
  if (minutes < 1) return "updated just now";
  if (minutes < 60) return `updated ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "updated yesterday" : `updated ${days} days ago`;
}
