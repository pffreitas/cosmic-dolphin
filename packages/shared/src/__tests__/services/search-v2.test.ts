import { describe, it, expect, beforeEach } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { getTestDatabase } from "../../test-utils/database";
import { BookmarkRepositoryImpl } from "../../repositories/bookmark.repository";
import {
  captureSearchWriterFence,
  finalizeSearchWriter,
  repairSearchProjections,
} from "../../repositories/search-projection";
import { ContentChunkRepositoryImpl } from "../../repositories/content-chunk.repository";
import { ChunkingServiceImpl } from "../../services/chunking.service";
import {
  SearchV2Service,
  SearchV2Controls,
} from "../../services/search-v2.service";
import {
  SearchTokenCodec,
  parseSearchIntent,
  searchExcerpt,
} from "../../services/search-v2.domain";
import type { EmbeddingService } from "../../services/embedding.service";
import type { AI } from "../../ai";

const vector = [1, ...Array(1535).fill(0)];
const controls: SearchV2Controls = {
  enabled: true,
  askEnabled: true,
  policy: {
    id: "fixture-policy",
    active: true,
    embeddingModel: "openai/text-embedding-3-small",
    ragModel: "openai/gpt-4o-mini",
    dimension: 1536,
    normalization: "nfc-lowercase-v1",
    corpusHash: "a".repeat(64),
    relatedThreshold: 0.9,
    askThreshold: 0.9,
  },
  tokens: new SearchTokenCodec(
    "fixture",
    new Map([["fixture", Buffer.alloc(32, 7)]]),
  ),
};
const embedding = {
  getModelId: () => controls.policy.embeddingModel,
  embedTextWithUsage: async () => ({ value: vector }),
} as unknown as EmbeddingService;
const db = getTestDatabase(),
  repository = new BookmarkRepositoryImpl(db);
const service = new SearchV2Service(
  db,
  embedding,
  {} as AI,
  controls,
  process.env.DATABASE_URL!,
);
const signal = () => new AbortController().signal;
let owner: string, other: string;
const intent = (query: string, scope: Record<string, unknown> = {}) =>
  parseSearchIntent({ query, scope });
const find = (query: string, options: Record<string, unknown> = {}) =>
  service.query(
    owner,
    intent(query),
    { limit: 20, mode: "literal", ...options },
    signal(),
  );
async function save(title: string, extra: Record<string, unknown> = {}) {
  return repository.create({
    user_id: owner,
    source_url: `https://example.com/${randomUUID()}`,
    title,
    ...extra,
  } as Parameters<typeof repository.create>[0]);
}
beforeEach(() => {
  owner = randomUUID();
  other = randomUUID();
});

describe("Search V2 current corpus", () => {
  it("admits validated Lightpanda articles from stored current generations and excludes non-articles", async () => {
    const chunks = new ContentChunkRepositoryImpl(db);
    for (const [site, status, expected] of [
      ["Publisher", "complete", "extracted_article"],
      ["YouTube", "complete", "non_article"],
      ["X (formerly Twitter)", "complete", "non_article"],
      ["Publisher", "partial", "non_article"],
    ]) {
      const row = await save("Lightpanda saved source", { metadata: { openGraph: { site_name: site } } });
      await repository.insertScrapedUrlContents(row.id, {
        title: "Source", content: "<p>Lightpanda provenance original passage.</p>",
        metadata: { extraction: { status, provider: "lightpanda" } },
      } as any);
      const source = await db.selectFrom("scraped_url_contents").selectAll().where("bookmark_id", "=", row.id).executeTakeFirstOrThrow();
      expect(source.metadata.extraction.provider).toBe("lightpanda");
      expect(source.search_origin).toBe(expected);
      const pieces = new ChunkingServiceImpl().chunkHtml(source.content);
      const staged = await chunks.stageTextGeneration(source.id, source.search_text!, pieces, source.search_source_version, owner);
      for (const id of staged.chunkIds) await chunks.updateTextChunkEmbedding(id, vector, controls.policy.embeddingModel);
      expect(await chunks.publishTextGeneration(source.id, staged.sourceVersion, staged.generation, controls.policy.embeddingModel, pieces.length, owner)).toBe(true);
    }
    const page = await find("provenance");
    expect(page.hits.filter(hit => hit.evidence.origin === "extracted_article")).toHaveLength(1);
    expect(page.hits.filter(hit => hit.evidence.origin === "stored_content")).toHaveLength(3);
    const events = [];
    for await (const event of service.ask(owner, { intent: page.intent, runId: randomUUID(), dateAnchor: page.dateAnchor, ownerRevision: page.ownerRevision }, signal())) {
      events.push(event);
      if (event.event === "sources") break;
    }
    expect(events[1]).toMatchObject({ event: "sources", sources: [{ passages: [{ field: "article", origin: "extracted_article" }] }] });
    expect((events[1] as any).sources).toHaveLength(1);
  });

  it("finds late original text, notes, archive and current legacy edits without reprocessing", async () => {
    const article = await save("Article", {
      is_archived: true,
      processing_status: "failed",
    });
    await repository.insertScrapedUrlContents(article.id, {
      title: "Article",
      content: `<p>${"early words ".repeat(900)}</p><p>Late café recovery phrase.</p>`,
      metadata: { extraction: { status: "complete", provider: "user_paste" } },
    } as any);
    const page = await find("café recovery");
    expect(page.hits.map((hit) => hit.bookmarkId)).toEqual([article.id]);
    expect(page.hits[0].evidence).toMatchObject({
      field: "article",
      origin: "pasted_article",
    });
    expect(page.hits[0].evidence.text).toContain("café recovery");
    await db
      .updateTable("bookmarks")
      .set({ user_note: "Legacy acknowledgment phrase" })
      .where("id", "=", article.id)
      .execute();
    const note = await find("acknowledgment");
    expect(note.hits[0].evidence).toMatchObject({
      field: "note",
      origin: "owner_text",
    });
    expect(await repairSearchProjections(db, { owner })).toBe(1);
    expect(await repairSearchProjections(db, { owner })).toBe(0);
    expect((await find("acknowledgment")).hits[0].bookmarkId).toBe(article.id);
  });
  describe("with saves that have no search document", () => {
    const paragraph = `<div><p>${"ordinary article words ".repeat(12)}<a href="https://example.com"><b>link</b></a></p></div>`;
    async function unindexed(count: number, paragraphs: number) {
      const body = paragraph.repeat(paragraphs) + "<p>buried phrase</p>";
      for (let i = 0; i < count; i++) {
        const row = await save(i < 3 ? `Coding agents ${i}` : `Essay ${i}`);
        await repository.insertScrapedUrlContents(row.id, {
          title: "Source",
          content: body,
          metadata: {},
        } as any);
      }
      await sql`update scraped_url_contents set search_text=null where bookmark_id in (select id from bookmarks where user_id=${owner})`.execute(
        db,
      );
      await db
        .updateTable("bookmarks")
        .set({ search_document_version: 0, search_document: null })
        .where("user_id", "=", owner)
        .execute();
    }

    it("returns and pages metadata matches within the deadline when bodies cannot all be read", async () => {
      await unindexed(150, 900);
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(new Error("deadline")), 3000);
      const started = Date.now();
      let lastTick = Date.now(),
        longestStall = 0;
      const ticks = setInterval(() => {
        longestStall = Math.max(longestStall, Date.now() - lastTick);
        lastTick = Date.now();
      }, 5);
      try {
        const page = await service.query(
          owner,
          intent("coding agents"),
          { limit: 2, mode: "literal" },
          abort.signal,
        );
        expect(Date.now() - started).toBeLessThan(2600);
        expect(longestStall).toBeLessThan(500);
        expect(page.coverage).toMatchObject({
          literal: "failed",
          status: "limited",
        });
        expect(page.hits).toHaveLength(2);
        const next = await find("coding agents", {
          limit: 2,
          cursor: page.nextCursor,
        });
        expect(next.coverage.literal).toBe("failed");
        expect(next.hasMore).toBe(false);
        expect(
          [...page.hits, ...next.hits].map((hit) => hit.title).sort(),
        ).toEqual(["Coding agents 0", "Coding agents 1", "Coding agents 2"]);
      } finally {
        clearTimeout(timer);
        clearInterval(ticks);
      }
    }, 60000);

    it("reads every body when they fit in the allowance", async () => {
      await unindexed(4, 1);
      const page = await find("buried phrase");
      expect(page.hits).toHaveLength(4);
      expect(page.coverage).toMatchObject({
        literal: "ok",
        status: "complete",
      });
    });
  });
  it("includes descendants and filters the whole eligible set before ranking or paging", async () => {
    const parent = await db
      .insertInto("collections")
      .values({ user_id: owner, name: "Parent" })
      .returningAll()
      .executeTakeFirstOrThrow();
    const child = await db
      .insertInto("collections")
      .values({ user_id: owner, name: "Child", parent_id: parent.id })
      .returningAll()
      .executeTakeFirstOrThrow();
    for (let i = 0; i < 30; i++)
      await save("Target", { created_at: new Date(Date.now() + i) });
    const wanted = await save("Target", {
      collection_id: child.id,
      is_archived: true,
      cosmic_tags: ["CAFÉ"],
    });
    const page = await service.query(
      owner,
      intent("target", {
        collectionId: parent.id,
        tag: "cafe\u0301",
        archive: "archived",
      }),
      { limit: 1, mode: "literal" },
      signal(),
    );
    expect(page.hits.map((hit) => hit.bookmarkId)).toEqual([wanted.id]);
    expect(page.hits[0].collectionPath.map((item) => item.name)).toEqual([
      "Parent",
      "Child",
    ]);
    expect(page.hasMore).toBe(false);
  });
  it("continues all unchanged distinct identities and rejects revision and owner changes", async () => {
    for (let i = 0; i < 7; i++) await save("Shared target");
    let page = await find("target", { limit: 2 });
    const ids: string[] = [];
    while (true) {
      ids.push(...page.hits.map((hit) => hit.bookmarkId));
      if (!page.hasMore) break;
      page = await find("target", { limit: 2, cursor: page.nextCursor });
    }
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
    const first = await find("target", { limit: 2 });
    await expect(
      service.query(
        other,
        intent("target"),
        { limit: 2, mode: "literal", cursor: first.nextCursor },
        signal(),
      ),
    ).rejects.toMatchObject({ code: "INVALID_CURSOR" });
    await save("Target newer");
    await expect(
      find("target", { limit: 2, cursor: first.nextCursor }),
    ).rejects.toMatchObject({ code: "RESULTS_CHANGED" });
  });
  it("binds evidence to source identity and does not renew changed quotes", async () => {
    const row = await save("Save");
    await repository.insertScrapedUrlContents(row.id, {
      title: "Save",
      content: "First original passage",
      metadata: { extraction: { provider: "user_paste", status: "complete" } },
    } as any);
    const page = await find("original"),
      token = page.hits[0].evidence.evidenceToken;
    expect(
      (await service.resolveEvidence(owner, token, signal())).evidence.text,
    ).toBe("First original passage");
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", row.id)
      .executeTakeFirstOrThrow();
    await db
      .updateTable("scraped_url_contents")
      .set({ content: "Second original passage" })
      .where("id", "=", source.id)
      .execute();
    await expect(
      service.resolveEvidence(owner, token, signal()),
    ).rejects.toMatchObject({ code: "EVIDENCE_CHANGED" });
    const current = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("id", "=", source.id)
      .executeTakeFirstOrThrow();
    expect(current.search_source_version).not.toBe(
      source.search_source_version,
    );
    expect(current.active_chunk_generation).toBeNull();
  });
  it("ranks saves before limits and excludes unproven or below-threshold vectors", async () => {
    const first = await save("One"),
      second = await save("Two"),
      unproven = await save("Unproven");
    for (const [row, count] of [
      [first, 20],
      [second, 1],
      [unproven, 1],
    ] as const) {
      await repository.insertScrapedUrlContents(row.id, {
        title: row.title!,
        content: Array(count).fill("Trusted original passage").join("\n"),
        metadata: {
          extraction: { provider: "user_paste", status: "complete" },
        },
      } as any);
      const source = await db
        .selectFrom("scraped_url_contents")
        .selectAll()
        .where("bookmark_id", "=", row.id)
        .executeTakeFirstOrThrow();
      const generation = randomUUID();
      for (let i = 0; i < count; i++) {
        const chunk = await db
          .insertInto("content_chunks")
          .values({
            scraped_content_id: source.id,
            chunk_type: "text",
            index: i,
            size: 24,
            start_position: i * 25,
            end_position: i * 25 + 24,
            source_version: source.search_source_version,
            generation,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await sql`insert into text_chunks(chunk_id,content,embedding,embedding_model) values(${chunk.id},'Trusted original passage',${`[${vector.join(",")}]`}::vector,${row.id === unproven.id ? null : controls.policy.embeddingModel})`.execute(
          db,
        );
      }
      if (row.id !== unproven.id)
        await db
          .updateTable("scraped_url_contents")
          .set({ active_chunk_generation: generation })
          .where("id", "=", source.id)
          .execute();
    }
    const page = await service.query(
      owner,
      intent("Unrelated wording"),
      { limit: 2, mode: "hybrid" },
      signal(),
    );
    expect(new Set(page.hits.map((hit) => hit.bookmarkId))).toEqual(
      new Set([first.id, second.id]),
    );
    expect(
      page.hits.every(
        (hit) => hit.match === "related" && hit.evidence.ranges.length === 0,
      ),
    ).toBe(true);
    expect(page.coverage.unembeddedSaves).toBe(1);
    expect(page.coverage.status).toBe("limited");
  });
  it("returns honest zero-row degradation and keeps failed semantic continuation free of paid retries", async () => {
    let calls = 0;
    const unavailable = {
      ...embedding,
      embedTextWithUsage: async () => {
        calls++;
        throw new Error("Provider unavailable");
      },
    } as EmbeddingService;
    const degraded = new SearchV2Service(
      db,
      unavailable,
      {} as AI,
      controls,
      process.env.DATABASE_URL!,
    );
    const empty = await degraded.query(
      owner,
      intent("absent"),
      { limit: 1, mode: "hybrid" },
      signal(),
    );
    expect(empty.hits).toEqual([]);
    expect(empty.coverage).toMatchObject({
      literal: "ok",
      semantic: "failed",
      status: "limited",
    });
    await save("Budget target one");
    await save("Budget target two");
    const first = await degraded.query(
        owner,
        intent("target"),
        { limit: 1, mode: "hybrid" },
        signal(),
      ),
      before = calls;
    const next = await degraded.query(
      owner,
      first.intent,
      { limit: 1, mode: "hybrid", cursor: first.nextCursor },
      signal(),
    );
    expect(next.returnedCount).toBe(1);
    expect(calls).toBe(before);
    expect(next.coverage.status).toBe("limited");
  });
  it("reserves time to return the completed literal arm when semantic work reaches its deadline", async () => {
    await save("Deadline target");
    let canceled = false,
      calls = 0;
    const held = {
      ...embedding,
      embedTextWithUsage: async (
        _text: string,
        options: { signal?: AbortSignal },
      ) => {
        calls++;
        return new Promise((_, reject) =>
          options.signal!.addEventListener(
            "abort",
            () => {
              canceled = true;
              reject(options.signal!.reason);
            },
            { once: true },
          ),
        );
      },
    } as EmbeddingService;
    const limited = new SearchV2Service(
      db,
      held,
      {} as AI,
      controls,
      process.env.DATABASE_URL!,
    );
    const page = await limited.query(
      owner,
      intent("target"),
      { limit: 20, mode: "hybrid", deadline: Date.now() + 100 },
      signal(),
    );
    expect(page.returnedCount).toBe(1);
    expect(page.coverage).toMatchObject({
      literal: "ok",
      semantic: "failed",
      status: "limited",
    });
    expect(canceled).toBe(true);
    expect(calls).toBe(1);
  });
  it("keeps metadata-only matches out of Ask model context", async () => {
    await save("Important answer", { user_note: "Important answer evidence" });
    const page = await find("answer"),
      events = [];
    for await (const event of service.ask(
      owner,
      {
        intent: page.intent,
        runId: randomUUID(),
        dateAnchor: page.dateAnchor,
        ownerRevision: page.ownerRevision,
      },
      signal(),
    ))
      events.push(event);
    expect(events.map((event) => event.event)).toEqual([
      "start",
      "sources",
      "done",
    ]);
    expect(events[2]).toMatchObject({
      outcome: "abstained",
      reason: "no_sources",
    });
  });
  it("admits trusted pasted article text on a private save while excluding its note", async () => {
    const row = await save("Behind login", {
      is_private_link: true,
      user_note: "A private note must stay out of model context",
    });
    await repository.storePastedContent(
      row.id,
      owner,
      "Original private article passage.",
    );
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", row.id)
      .executeTakeFirstOrThrow();
    const chunksRepo = new ContentChunkRepositoryImpl(db),
      pieces = new ChunkingServiceImpl().chunkHtml(source.content);
    const staged = await chunksRepo.stageTextGeneration(
      source.id,
      source.search_text!,
      pieces,
      source.search_source_version,
      owner,
    );
    for (const id of staged.chunkIds)
      await chunksRepo.updateTextChunkEmbedding(
        id,
        vector,
        controls.policy.embeddingModel,
      );
    expect(
      await chunksRepo.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        pieces.length,
        owner,
      ),
    ).toBe(true);
    expect((await service.capabilities(owner, signal())).ask).toBe("ready");
    const page = await find("private article"),
      events = [];
    for await (const event of service.ask(
      owner,
      {
        intent: page.intent,
        runId: randomUUID(),
        dateAnchor: page.dateAnchor,
        ownerRevision: page.ownerRevision,
      },
      signal(),
    )) {
      events.push(event);
      if (event.event === "sources") break;
    }
    expect(events[1]).toMatchObject({
      event: "sources",
      sources: [
        {
          bookmarkId: row.id,
          passages: [{ origin: "pasted_article", field: "article" }],
        },
      ],
    });
    expect(JSON.stringify(events[1])).not.toContain("must stay out");
  });
  it("retains recognition fields and trusted pasted evidence even when they equal the private description", async () => {
    const body = "An original identical private description passage.";
    const row = await save(body, {
      is_private_link: true,
      metadata: { privateLink: { userDescription: body } },
    });
    await repository.storePastedContent(row.id, owner, body);
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", row.id)
      .executeTakeFirstOrThrow();
    const chunks = new ContentChunkRepositoryImpl(db),
      pieces = new ChunkingServiceImpl().chunkHtml(source.content);
    const staged = await chunks.stageTextGeneration(
      source.id,
      source.search_text!,
      pieces,
      source.search_source_version,
      owner,
    );
    for (const id of staged.chunkIds)
      await chunks.updateTextChunkEmbedding(
        id,
        vector,
        controls.policy.embeddingModel,
      );
    await chunks.publishTextGeneration(
      source.id,
      staged.sourceVersion,
      staged.generation,
      controls.policy.embeddingModel,
      pieces.length,
      owner,
    );
    const page = await find("identical private description");
    expect(page.hits[0].evidence.field).toBe("title");
    const events = [];
    for await (const event of service.ask(
      owner,
      {
        intent: page.intent,
        runId: randomUUID(),
        dateAnchor: page.dateAnchor,
        ownerRevision: page.ownerRevision,
      },
      signal(),
    )) {
      events.push(event);
      if (event.event === "sources") break;
    }
    expect(events[1]).toMatchObject({
      event: "sources",
      sources: [
        {
          bookmarkId: row.id,
          passages: [
            { field: "article", origin: "pasted_article", text: body },
          ],
        },
      ],
    });
  });
  it("rejects owner-transferred writer deltas and staged generation publication", async () => {
    const row = await save("Owner A", { processing_status: "processing" });
    await repository.insertScrapedUrlContents(row.id, {
      title: "Owner A",
      content: "An original source.",
      metadata: { extraction: { provider: "user_paste", status: "complete" } },
    } as any);
    const fence = await captureSearchWriterFence(db, row.id),
      source = await db
        .selectFrom("scraped_url_contents")
        .selectAll()
        .where("bookmark_id", "=", row.id)
        .executeTakeFirstOrThrow();
    const chunksRepo = new ContentChunkRepositoryImpl(db),
      pieces = new ChunkingServiceImpl().chunkHtml(source.content),
      staged = await chunksRepo.stageTextGeneration(
        source.id,
        source.search_text!,
        pieces,
        source.search_source_version,
        owner,
      );
    for (const id of staged.chunkIds)
      await chunksRepo.updateTextChunkEmbedding(
        id,
        vector,
        controls.policy.embeddingModel,
      );
    await db
      .updateTable("bookmarks")
      .set({ user_id: other })
      .where("id", "=", row.id)
      .execute();
    expect(
      await chunksRepo.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        pieces.length,
        owner,
      ),
    ).toBe(false);
    expect(
      await finalizeSearchWriter(
        db,
        row.id,
        fence,
        { title: "Stale A title" },
        { processing_status: "completed" },
      ),
    ).toBe("source_conflict");
    expect((await repository.findById(row.id))?.title).toBe("Owner A");
    expect((await repository.findById(row.id))?.processing_status).toBe(
      "processing",
    );
  });
  it("preserves owner metadata after paid work and publishes nothing on a source conflict", async () => {
    const row = await save("Before", { processing_status: "processing" }),
      fence = await captureSearchWriterFence(db, row.id);
    await repository.updateOwned(row.id, owner, {
      title: "Owner title",
      user_note: "Owner note",
    });
    expect(
      await finalizeSearchWriter(
        db,
        row.id,
        fence,
        { title: "Generated title", user_note: "Stale note" },
        { processing_status: "completed" },
      ),
    ).toBe("metadata_conflict");
    const current = await repository.findById(row.id);
    expect(current?.title).toBe("Owner title");
    expect(current?.user_note).toBe("Owner note");
    const expected = await captureSearchWriterFence(db, row.id);
    await repository.insertScrapedUrlContents(row.id, {
      title: "Owner title",
      content: "New body",
      metadata: { extraction: { provider: "user_paste", status: "complete" } },
    } as any);
    expect(
      await finalizeSearchWriter(
        db,
        row.id,
        expected,
        { cosmic_summary: "Stale generated summary" },
        { processing_status: "failed" },
      ),
    ).toBe("source_conflict");
    expect((await repository.findById(row.id))?.processing_status).toBe(
      "completed",
    );
    expect((await repository.findById(row.id))?.cosmic_summary).toBeNull();
  });
  it("keeps staged generations invisible until publication and invalidates active legacy chunk edits", async () => {
    const row = await save("Generation target");
    await repository.storePastedContent(
      row.id,
      owner,
      "Original generation target.",
    );
    await save("Other generation target");
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", row.id)
      .executeTakeFirstOrThrow();
    const chunks = new ContentChunkRepositoryImpl(db),
      pieces = new ChunkingServiceImpl().chunkHtml(source.content);
    const first = await find("generation target", { limit: 1 });
    const staged = await chunks.stageTextGeneration(
      source.id,
      source.search_text!,
      pieces,
      source.search_source_version,
      owner,
    );
    for (const id of staged.chunkIds)
      await chunks.updateTextChunkEmbedding(
        id,
        vector,
        controls.policy.embeddingModel,
      );
    expect(
      (await find("generation target", { limit: 1, cursor: first.nextCursor }))
        .returnedCount,
    ).toBe(1);
    expect(
      await chunks.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        pieces.length,
        owner,
      ),
    ).toBe(true);
    await expect(
      find("generation target", { limit: 1, cursor: first.nextCursor }),
    ).rejects.toMatchObject({ code: "RESULTS_CHANGED" });
    await db
      .insertInto("content_chunks")
      .values({
        scraped_content_id: source.id,
        chunk_type: "text",
        index: pieces.length,
        size: 1,
        start_position: 0,
        end_position: 1,
        source_version: source.search_source_version,
        generation: staged.generation,
      })
      .execute();
    expect(
      (
        await db
          .selectFrom("scraped_url_contents")
          .select("active_chunk_generation")
          .where("id", "=", source.id)
          .executeTakeFirstOrThrow()
      ).active_chunk_generation,
    ).toBeNull();
    await expect(
      db
        .updateTable("scraped_url_contents")
        .set({ active_chunk_generation: staged.generation })
        .where("id", "=", source.id)
        .execute(),
    ).rejects.toThrow("Search generation is incomplete or invalid");
  });
  it("fences legacy URL edits and labels a removed collection's old citation as changed", async () => {
    const collection = await db
      .insertInto("collections")
      .values({ user_id: owner, name: "Evidence scope" })
      .returningAll()
      .executeTakeFirstOrThrow();
    const row = await save("Scoped citation", { collection_id: collection.id }),
      fence = await captureSearchWriterFence(db, row.id);
    const page = await service.query(
      owner,
      intent("citation", { collectionId: collection.id }),
      { limit: 20, mode: "literal" },
      signal(),
    );
    await db
      .updateTable("bookmarks")
      .set({ source_url: "https://new-source.invalid/original" })
      .where("id", "=", row.id)
      .execute();
    const changedSource = await repository.findById(row.id);
    expect(
      await finalizeSearchWriter(
        db,
        row.id,
        fence,
        { title: "Stale enrichment" },
        { processing_status: "completed" },
      ),
    ).toBe("source_conflict");
    expect(await repository.findById(row.id)).toEqual(changedSource);
    expect((await repository.findById(row.id))?.source_url).toBe(
      "https://new-source.invalid/original",
    );
    await db
      .deleteFrom("collections")
      .where("id", "=", collection.id)
      .execute();
    await expect(
      service.resolveEvidence(
        owner,
        page.hits[0].evidence.evidenceToken,
        signal(),
      ),
    ).rejects.toMatchObject({ code: "EVIDENCE_CHANGED" });
    await expect(
      service.query(
        owner,
        page.intent,
        { limit: 20, mode: "literal" },
        signal(),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("publishes only a whole same-source/model generation with contiguous Unicode slices", async () => {
    const row = await save("Offsets");
    await repository.insertScrapedUrlContents(row.id, {
      title: "Offsets",
      content: "<p>😀 Café first paragraph.</p><p>Second paragraph.</p>",
      metadata: { extraction: { provider: "user_paste", status: "complete" } },
    } as any);
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", row.id)
      .executeTakeFirstOrThrow();
    const chunking = new ChunkingServiceImpl(),
      chunks = chunking.chunkHtml(source.content, {
        maxChunkSize: 24,
        chunkOverlap: 4,
      }),
      repositoryChunks = new ContentChunkRepositoryImpl(db);
    const staged = await repositoryChunks.stageTextGeneration(
      source.id,
      source.search_text!,
      chunks,
      source.search_source_version,
      owner,
    );
    expect(
      await repositoryChunks.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        chunks.length,
        owner,
      ),
    ).toBe(false);
    for (const id of staged.chunkIds)
      await repositoryChunks.updateTextChunkEmbedding(
        id,
        vector,
        controls.policy.embeddingModel,
      );
    expect(
      await repositoryChunks.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        chunks.length,
        owner,
      ),
    ).toBe(true);
    expect(
      chunks.every(
        (chunk) =>
          Array.from(source.search_text!)
            .slice(chunk.startPosition, chunk.endPosition)
            .join("") === chunk.content,
      ),
    ).toBe(true);
    await db
      .deleteFrom("text_chunks")
      .where("chunk_id", "=", staged.chunkIds[0])
      .execute();
    expect(
      (
        await db
          .selectFrom("scraped_url_contents")
          .select("active_chunk_generation")
          .where("id", "=", source.id)
          .executeTakeFirstOrThrow()
      ).active_chunk_generation,
    ).toBeNull();
    await expect(
      db
        .updateTable("scraped_url_contents")
        .set({ active_chunk_generation: staged.generation })
        .where("id", "=", source.id)
        .execute(),
    ).rejects.toThrow("Search generation is incomplete or invalid");
    await db
      .updateTable("scraped_url_contents")
      .set({ content: "Changed source" })
      .where("id", "=", source.id)
      .execute();
    expect(
      await repositoryChunks.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        controls.policy.embeddingModel,
        chunks.length,
        owner,
      ),
    ).toBe(false);
  });
});
describe("Search boundary and excerpt", () => {
  it("maps contextual lowercase, Hangul composition and emoji to original code point spans", () => {
    for (const [text, query, original] of [
      ["A ΟΣ end.", "ος", "ΟΣ"],
      ["A \u1100\u1161 end.", "가", "\u1100\u1161"],
      ["A 👩‍💻 end.", "👩‍💻", "👩‍💻"],
    ]) {
      const excerpt = searchExcerpt(text, query);
      expect(excerpt.ranges).toHaveLength(1);
      expect(
        Array.from(excerpt.text)
          .slice(excerpt.ranges[0].start, excerpt.ranges[0].end)
          .join(""),
      ).toBe(original);
    }
    const text =
      "first " + "empty padding ".repeat(300) + "alpha and beta late finding.";
    expect(searchExcerpt(text, "alpha beta").text).toContain("alpha and beta");
    expect(() => intent("\uD800")).toThrow("INVALID_REQUEST");
  });
  it("treats punctuation and URL input literally and rejects Unicode over-budget input", () => {
    expect(intent("  https://example.com/a?q=1  ").query).toBe(
      "https://example.com/a?q=1",
    );
    expect(() => intent("😀".repeat(501))).toThrow("INVALID_REQUEST");
    const excerpt = searchExcerpt("A cafe\u0301 😀 thought.", "café");
    expect(
      Array.from(excerpt.text)
        .slice(excerpt.ranges[0].start, excerpt.ranges[0].end)
        .join(""),
    ).toBe("cafe\u0301");
  });
  it("authenticates encrypted tokens, expires them and never discloses query text", () => {
    let now = 10;
    const codec = new SearchTokenCodec(
      "test",
      new Map([["test", Buffer.alloc(32, 3)]]),
      () => now,
    );
    const token = codec.seal({
      kind: "query",
      owner,
      expires: 20,
      query: "private words",
    });
    expect(token).not.toContain("private");
    expect(codec.open(token, "query", owner).query).toBe("private words");
    expect(() =>
      codec.open(token.slice(0, -3) + "xxx", "query", owner),
    ).toThrow("INVALID_CURSOR");
    now = 20;
    expect(() => codec.open(token, "query", owner)).toThrow("CURSOR_EXPIRED");
  });
});
