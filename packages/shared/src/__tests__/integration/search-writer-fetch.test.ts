import { describe, it, expect } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { getTestDatabase } from "../../test-utils/database";
import { BookmarkRepositoryImpl } from "../../repositories/bookmark.repository";
import { CollectionRepositoryImpl } from "../../repositories/collection.repository";
import { ContentChunkRepositoryImpl } from "../../repositories/content-chunk.repository";
import { BookmarkProcessingRepositoryImpl } from "../../repositories/bookmark-processing.repository";
import { BookmarkServiceImpl } from "../../services/bookmark.service";
import { BookmarkProcessorServiceImpl } from "../../services/bookmark.processor.service";
import type { AI } from "../../ai";
import type { WebScrapingService } from "../../services/web-scraping.service";

const db = getTestDatabase();
const repository = new BookmarkRepositoryImpl(db);
const collections = new CollectionRepositoryImpl(db);
const scraped = {
  title: "Fetched title",
  content: "<p>Fetched original article.</p>",
  metadata: { extraction: { status: "complete", provider: "lightpanda" }, openGraph: { title: "Fetched title" } },
};

describe("fetch writer ownership", () => {
  it.each(["transfer", "replace", "url"])("rejects held fetched body and terminal after %s", async (change) => {
    const owner = randomUUID(), other = randomUUID();
    const row = await repository.create({ user_id: owner, source_url: "https://example.com/held", title: "Original title" });
    await repository.insertScrapedUrlContents(row.id, {
      title: "Pending", content: "Pending source",
      metadata: { extraction: { status: "pending", provider: "lightpanda" } },
    } as any);
    let release!: () => void, started!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const fetching = new Promise<void>(resolve => { started = resolve; });
    const service = new BookmarkServiceImpl(repository, { scrape: async () => { started(); await held; return scraped; } } as unknown as WebScrapingService);
    const processor = new BookmarkProcessorServiceImpl(service, new ContentChunkRepositoryImpl(db), collections,
      { newSession: async () => ({}) } as unknown as AI, new BookmarkProcessingRepositoryImpl(db));
    const result = processor.process(row.id, owner, { phase: "fetch" }).then(() => null, error => error);
    await fetching;
    if (change === "transfer") await db.updateTable("bookmarks").set({ user_id: other, title: "B's title", processing_status: "completed" }).where("id", "=", row.id).execute();
    if (change === "url") await db.updateTable("bookmarks").set({ source_url: "https://example.com/replaced", processing_status: "completed" }).where("id", "=", row.id).execute();
    if (change === "replace") {
      await repository.updateScrapedUrlContents((await repository.getScrapedUrlContent(row.id))!.id, { title: "Replacement", content: "Current owner replacement", metadata: { extraction: { status: "complete", provider: "user_paste" } } } as any);
      await db.updateTable("bookmarks").set({ processing_status: "completed" }).where("id", "=", row.id).execute();
    }
    const before = await db.selectFrom("bookmarks").selectAll().where("id", "=", row.id).executeTakeFirstOrThrow();
    const sourceBefore = await db.selectFrom("scraped_url_contents").selectAll().where("bookmark_id", "=", row.id).executeTakeFirstOrThrow();
    release();
    expect((await result)?.name).toBe("SearchWriterSourceConflict");
    expect(await db.selectFrom("bookmarks").selectAll().where("id", "=", row.id).executeTakeFirstOrThrow()).toEqual(before);
    expect(await db.selectFrom("scraped_url_contents").selectAll().where("bookmark_id", "=", row.id).executeTakeFirstOrThrow()).toEqual(sourceBefore);
  });

  it("preserves owner metadata edits while accepting same-source fetched content", async () => {
    const owner = randomUUID();
    const row = await repository.create({ user_id: owner, source_url: "https://example.com/edited", title: "Placeholder", metadata: { originalUrl: "https://example.com/original", titleOrigin: "pipeline" } });
    const service = new BookmarkServiceImpl(repository, { scrape: async () => {
      await db.updateTable("bookmarks").set({ title: "Owner title", user_note: "Owner note", metadata: { originalUrl: "https://example.com/original", privateLink: { userDescription: "Owner description" } } }).where("id", "=", row.id).execute();
      return scraped;
    } } as unknown as WebScrapingService);
    await service.ensureScrapedContent((await service.findByIdAndUser(row.id, owner))!);
    const current = await repository.findByIdAndUser(row.id, owner);
    expect(current).toMatchObject({ title: "Owner title", user_note: "Owner note", metadata: { privateLink: { userDescription: "Owner description" } } });
    expect((await repository.getScrapedUrlContent(row.id))?.content).toBe(scraped.content);
  });
});
