import { Kysely, sql } from "kysely";
import { Database, BookmarkUpdate } from "../database/schema";
import { ChunkingServiceImpl } from "../services/chunking.service";
import { normalizeSearchText } from "../services/search-v2.domain";

const chunking = new ChunkingServiceImpl();
export async function markCurrentSearchWriter(
  db: Kysely<Database>,
): Promise<void> {
  await sql`select set_config('cosmic.search_current_writer','v2',true)`.execute(
    db,
  );
}
export interface SearchWriterFence {
  readonly ownerId: string;
  readonly sourceUrl: string;
  readonly enrichmentRevision: string;
  readonly sourceVersion: string | null;
  readonly titleOrigin?: "pipeline" | "owner";
}
export class SearchWriterSourceConflict extends Error {
  constructor(detail?: string) {
    super(`Search source changed during processing${detail ? `: ${detail}` : ""}`);
    this.name = "SearchWriterSourceConflict";
  }
}
export type SearchWriterOutcome =
  | "applied"
  | "metadata_conflict"
  | "source_conflict";
export async function captureSearchWriterFence(
  db: Kysely<Database>,
  id: string,
  expectedOwner?: string,
  expectedSourceUrl?: string,
): Promise<SearchWriterFence> {
  return db.transaction().execute(async (trx) => {
    await markCurrentSearchWriter(trx);
    const row = await trx
      .selectFrom("bookmarks")
      .select([
        "enrichment_revision",
        "search_document_version",
        "user_id",
        "source_url",
        "metadata",
      ])
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirstOrThrow();
    if ((expectedOwner !== undefined && row.user_id !== expectedOwner) ||
      (expectedSourceUrl !== undefined && row.source_url !== expectedSourceUrl))
      throw new SearchWriterSourceConflict();
    if (row.search_document_version === 0)
      await rebuildSearchProjection(trx, id);
    const source = await trx
      .selectFrom("scraped_url_contents")
      .select("search_source_version")
      .where("bookmark_id", "=", id)
      .executeTakeFirst();
    return {
      ownerId: row.user_id,
      sourceUrl: row.source_url,
      enrichmentRevision: String(row.enrichment_revision),
      sourceVersion: source?.search_source_version ?? null,
      ...(row.metadata?.titleOrigin === "pipeline" ||
      row.metadata?.titleOrigin === "owner"
        ? { titleOrigin: row.metadata.titleOrigin }
        : {}),
    };
  });
}
export async function finalizeSearchWriter(
  db: Kysely<Database>,
  id: string,
  fence: SearchWriterFence,
  delta: BookmarkUpdate,
  terminal: BookmarkUpdate,
  within?: (trx: Kysely<Database>) => Promise<void>,
): Promise<SearchWriterOutcome> {
  return db.transaction().execute(async (trx) => {
    await markCurrentSearchWriter(trx);
    const row = await trx
      .selectFrom("bookmarks")
      .selectAll()
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirst();
    const source = await trx
      .selectFrom("scraped_url_contents")
      .select("search_source_version")
      .where("bookmark_id", "=", id)
      .executeTakeFirst();
    let outcome: SearchWriterOutcome;
    if (
      !row ||
      row.user_id !== fence.ownerId ||
      row.source_url !== fence.sourceUrl ||
      (source?.search_source_version ?? null) !== fence.sourceVersion
    )
      outcome = "source_conflict";
    else {
      outcome =
        String(row.enrichment_revision) === fence.enrichmentRevision
          ? "applied"
          : "metadata_conflict";
      const fields: BookmarkUpdate = outcome === "applied" ? { ...delta } : {};
      for (const key of [
        "cosmic_images",
        "cosmic_links",
        "cosmic_key_points",
      ] as const)
        if (fields[key] && typeof fields[key] !== "string")
          fields[key] = JSON.stringify(fields[key]);
      await trx
        .updateTable("bookmarks")
        .set({ ...fields, ...terminal, updated_at: new Date() })
        .where("id", "=", id)
        .execute();
      await rebuildSearchProjection(trx, id);
    }
    await within?.(trx);
    return outcome;
  });
}
export async function rebuildSearchProjection(
  db: Kysely<Database>,
  bookmarkId: string,
): Promise<void> {
  await markCurrentSearchWriter(db);
  const bookmark = await db
    .selectFrom("bookmarks")
    .selectAll()
    .where("id", "=", bookmarkId)
    .forUpdate()
    .executeTakeFirst();
  if (!bookmark) return;
  const source = await db
    .selectFrom("scraped_url_contents")
    .selectAll()
    .where("bookmark_id", "=", bookmarkId)
    .executeTakeFirst();
  const text = source ? chunking.stripHtml(source.content) : "";
  if (source && source.search_text !== text)
    await db
      .updateTable("scraped_url_contents")
      .set({ search_text: text })
      .where("id", "=", source.id)
      .where("search_source_version", "=", source.search_source_version)
      .execute();
  const metadata = bookmark.metadata ?? {};
  const parts = [
    bookmark.title,
    bookmark.source_url,
    metadata.originalUrl,
    (bookmark.cosmic_tags ?? []).join(" "),
    metadata.openGraph?.description,
    metadata.privateLink?.userDescription,
    bookmark.user_note,
    bookmark.cosmic_brief_summary,
    bookmark.cosmic_summary,
  ].filter((value) => typeof value === "string" && value);
  await db
    .updateTable("bookmarks")
    .set({
      quick_access: parts.join(" "),
      search_document: [...parts, text].map(normalizeSearchText).join("\n"),
      search_document_version: 1,
    })
    .where("id", "=", bookmarkId)
    .execute();
}

export async function repairSearchProjections(
  db: Kysely<Database>,
  options: { owner?: string; limit?: number } = {},
): Promise<number> {
  const limit = options.limit ?? 128;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500)
    throw new Error("Invalid repair batch");
  return db.transaction().execute(async (trx) => {
    let query = trx
      .selectFrom("bookmarks")
      .select("id")
      .where("search_document_version", "=", 0)
      .orderBy("id")
      .limit(limit)
      .forUpdate()
      .skipLocked();
    if (options.owner) query = query.where("user_id", "=", options.owner);
    const rows = await query.execute();
    for (const row of rows) await rebuildSearchProjection(trx, row.id);
    return rows.length;
  });
}
