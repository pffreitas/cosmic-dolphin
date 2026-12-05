import type {
  SearchHitV2,
  SearchIntentV2,
  SearchEvidenceV2,
  SearchFacetItemV2,
} from "@cosmic-dolphin/api-client";
import type { Bookmark } from "./api";
import { normalizeSearchQuery } from "./search-history";

export interface OfflineSearch {
  hits: SearchHitV2[];
  missingMetadata: number;
  cachedAt: string;
  collections: SearchFacetItemV2[];
  tags: SearchFacetItemV2[];
}
export function offlineFind(
  owner: string,
  intent: SearchIntentV2,
  bookmarks: Bookmark[],
  cachedAt: string,
  now = Date.now(),
): OfflineSearch {
  const owned = bookmarks.filter((b) => b.userId === owner);
  const normalize = (text: string) => text.normalize("NFC").toLowerCase();
  const terms = normalizeSearchQuery(intent.query).toLowerCase().split(" ");
  const collections = new Map<string, SearchFacetItemV2>();
  const tags = new Set<string>();
  let missingMetadata = 0;
  const hits: SearchHitV2[] = [];
  for (const b of owned) {
    b.collectionPath?.forEach((p, index) =>
      collections.set(p.id, {
        id: p.id,
        label: p.name,
        path: b.collectionPath!.slice(0, index + 1).map((p) => p.name),
      }),
    );
    b.cosmicTags?.forEach((t) => tags.add(normalize(t)));
    const s = intent.scope;
    const date = Date.parse(b.createdAt);
    if (
      (s.collectionId && !b.collectionPath) ||
      (s.dateRange !== "any" && !Number.isFinite(date)) ||
      (s.readStatus !== "all" &&
        b.isRead === undefined &&
        b.readAt === undefined) ||
      (s.archive !== "all" && b.isArchived === undefined) ||
      (s.tag && !b.cosmicTags)
    ) {
      ++missingMetadata;
      continue;
    }
    if (
      s.collectionId &&
      !b.collectionPath?.some((p) => p.id === s.collectionId)
    )
      continue;
    const scopedTag = s.tag ? normalize(s.tag) : undefined;
    if (scopedTag && !b.cosmicTags?.some((t) => normalize(t) === scopedTag))
      continue;
    const isRead = b.isRead ?? !!b.readAt;
    if (
      (s.readStatus === "read" && !isRead) ||
      (s.readStatus === "unread" && isRead)
    )
      continue;
    if (
      (s.archive === "active" && b.isArchived) ||
      (s.archive === "archived" && !b.isArchived)
    )
      continue;
    const days = { week: 7, month: 30, year: 365, any: Infinity }[s.dateRange];
    if (s.dateRange !== "any" && date < now - days * 86400000) continue;

    const fields: {
      field: SearchEvidenceV2["field"];
      text: string;
      origin: SearchEvidenceV2["origin"];
    }[] = [
      { field: "title", text: b.title || "", origin: "metadata" },
      { field: "url", text: b.sourceUrl, origin: "metadata" },
      {
        field: "tags",
        text: b.cosmicTags?.join(" ") || "",
        origin: "metadata",
      },
      {
        field: "generated_summary",
        text: b.cosmicBriefSummary || "",
        origin: "generated",
      },
      {
        field: "description",
        text: b.metadata?.openGraph?.description || "",
        origin: "metadata",
      },
      {
        field: "private_description",
        text:
          (b.metadata as { privateLink?: { userDescription?: string } })
            ?.privateLink?.userDescription ||
          (b as Bookmark & { description?: string }).description ||
          "",
        origin: "owner_text",
      },
    ];
    if (
      !terms.every((term) =>
        fields.some((f) => normalize(f.text).includes(term)),
      )
    )
      continue;
    const field =
      fields.find((f) => normalize(f.text).includes(terms.join(" "))) ||
      fields.find((f) => terms.some((t) => normalize(f.text).includes(t)))!;
    const characters = Array.from(field.text);
    const position = Math.max(
      0,
      ...terms
        .map((term) => normalize(field.text).indexOf(term))
        .filter((p) => p >= 0),
    );
    const location = Math.max(
      0,
      Array.from(field.text.slice(0, position)).length - 100,
    );
    let domain = b.sourceUrl;
    try {
      domain = new URL(b.sourceUrl).hostname;
    } catch {}
    hits.push({
      bookmarkId: b.id,
      title: b.title || b.sourceUrl,
      sourceUrl: b.sourceUrl,
      domain,
      savedAt: new Date(Number.isFinite(date) ? date : 0),
      updatedAt: new Date(b.updatedAt || 0),
      collectionPath: b.collectionPath || [],
      tags: b.cosmicTags || [],
      isRead,
      isArchived: !!b.isArchived,
      isPrivateLink: !!b.isPrivateLink,
      processingStatus: b.processingStatus || "idle",
      readingTimeMinutes: b.metadata?.readingTime,
      match: "literal",
      evidence: {
        ...field,
        text: characters.slice(location, location + 600).join(""),
        ranges: [],
        evidenceToken: "",
      },
      displayTruncated: [],
    });
  }
  hits.sort(
    (a, b) =>
      b.savedAt.getTime() - a.savedAt.getTime() ||
      a.bookmarkId.localeCompare(b.bookmarkId),
  );
  return {
    hits,
    missingMetadata,
    cachedAt,
    collections: [...collections.values()],
    tags: [...tags].sort().map((t) => ({ id: t, label: t })),
  };
}
