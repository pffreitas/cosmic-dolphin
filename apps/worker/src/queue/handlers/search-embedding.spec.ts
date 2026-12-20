import { afterAll, beforeEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "kysely";
import {
  BookmarkRepositoryImpl,
  ContentChunkRepositoryImpl,
  EmbeddingService,
  SearchEmbeddingService,
} from "@cosmic-dolphin/shared";
import {
  getTestDatabase,
  closeTestDatabase,
} from "@cosmic-dolphin/shared/dist/test-utils/database";
import { SearchEmbeddingHandler } from "./search-embedding.handler";

const MODEL = "openai/text-embedding-3-small";
const OLD = new Date("2026-01-02T03:04:05Z");
const db = getTestDatabase(),
  repository = new BookmarkRepositoryImpl(db);
let bought: string[][] = [];
let embed = async (texts: string[]) =>
  texts.map(() => [1, ...Array(1535).fill(0)]);
const embedder = {
  getModelId: () => MODEL,
  async embedTextsWithUsage(texts: string[]) {
    bought.push(texts);
    return { value: await embed(texts), usage: { totalTokens: 7 } };
  },
} as unknown as EmbeddingService;
const service = new SearchEmbeddingService(
  db,
  new ContentChunkRepositoryImpl(db),
  embedder,
);
afterAll(closeTestDatabase);
beforeEach(() => {
  bought = [];
  embed = async (texts) => texts.map(() => [1, ...Array(1535).fill(0)]);
});

const read = (id: string) =>
  db
    .selectFrom("bookmarks")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
const chunksOf = async (id: string) =>
  (
    await sql<{ generation: string; active: string; model: string }>`
      select c.generation,s.active_chunk_generation as active,t.embedding_model as model
      from scraped_url_contents s join content_chunks c on c.scraped_content_id=s.id
      join text_chunks t on t.chunk_id=c.id where s.bookmark_id=${id}`.execute(
      db,
    )
  ).rows;

/** A save as it looked before Search V2: read long ago, failed, no vectors. */
async function oldSave(owner: string, content = "<p>An old article.</p>") {
  const row = await repository.create({
    user_id: owner,
    source_url: `https://old.invalid/${randomUUID()}`,
    title: "Old",
    updated_at: OLD,
    processing_completed_at: OLD,
    processing_status: "failed",
    processing_error: "kept",
  } as Parameters<typeof repository.create>[0]);
  if (content !== null)
    await repository.insertScrapedUrlContents(row.id, {
      title: "Old",
      content,
      metadata: {},
    } as any);
  return row.id;
}

test("creates vectors once and leaves the save's status and feed dates alone", async () => {
  const owner = randomUUID(),
    id = await oldSave(owner);
  expect(await service.embedMissing(id, owner)).toEqual({
    outcome: "embedded",
    chunks: 1,
    tokens: 7,
  });
  const chunks = await chunksOf(id);
  expect(chunks).toHaveLength(1);
  expect(chunks[0].generation).toBe(chunks[0].active);
  expect(chunks[0].model).toBe(MODEL);
  const row = await read(id);
  expect(row.updated_at).toEqual(OLD);
  expect(row.processing_completed_at).toEqual(OLD);
  expect(row.processing_status).toBe("failed");
  expect(row.processing_error).toBe("kept");

  expect((await service.embedMissing(id, owner)).outcome).toBe("current");
  expect(bought).toHaveLength(1);
});

test("buys nothing for other owners, deleted, running or empty saves", async () => {
  const owner = randomUUID();
  const id = await oldSave(owner),
    empty = await oldSave(owner, "<p> </p>"),
    none = await oldSave(owner, null);
  expect((await service.embedMissing(id, randomUUID())).outcome).toBe(
    "missing",
  );
  expect((await service.embedMissing(randomUUID(), owner)).outcome).toBe(
    "missing",
  );
  expect((await service.embedMissing(empty, owner)).outcome).toBe("no_text");
  expect((await service.embedMissing(none, owner)).outcome).toBe("no_text");
  await db
    .updateTable("bookmarks")
    .set({ processing_status: "processing" })
    .where("id", "=", id)
    .execute();
  expect((await service.embedMissing(id, owner)).outcome).toBe("processing");
  expect(bought).toHaveLength(0);
});

test("a provider failure leaves no partial vectors and can be retried", async () => {
  const owner = randomUUID(),
    id = await oldSave(owner);
  embed = async () => {
    throw new Error("provider down");
  };
  await expect(service.embedMissing(id, owner)).rejects.toThrow(
    "provider down",
  );
  expect(await chunksOf(id)).toHaveLength(0);
  embed = async (texts) => texts.map(() => [1, ...Array(1535).fill(0)]);
  expect((await service.embedMissing(id, owner)).outcome).toBe("embedded");
});

test("text that changes while vectors are bought is never published", async () => {
  const owner = randomUUID(),
    id = await oldSave(owner);
  embed = async (texts) => {
    await db
      .updateTable("scraped_url_contents")
      .set({ content: "<p>Replaced.</p>" })
      .where("bookmark_id", "=", id)
      .execute();
    return texts.map(() => [1, ...Array(1535).fill(0)]);
  };
  await expect(service.embedMissing(id, owner)).rejects.toThrow(
    "source changed",
  );
  expect(await chunksOf(id)).toHaveLength(0);
});

test("embeds every stored text of a save that was reprocessed into two", async () => {
  const owner = randomUUID(),
    id = await oldSave(owner, null);
  // Rows this size cannot be updated in place, so cleaning the first text moves
  // it behind the second, which is what made these saves fail in production.
  for (const name of ["First", "Second"])
    await sql`insert into scraped_url_contents(bookmark_id,title,content,metadata)
      select ${id},${name},'<p>' || ${name}::text || ' ' || string_agg(md5(random()::text),'') || '</p>','{}'
      from generate_series(1,55)`.execute(db);
  const result = await service.embedMissing(id, owner);
  expect(result).toMatchObject({ outcome: "embedded", storedTexts: 2 });
  const chunks = await chunksOf(id);
  expect(chunks).toHaveLength(result.chunks);
  expect(new Set(chunks.map((chunk) => chunk.generation)).size).toBe(2);
  for (const chunk of chunks) expect(chunk.generation).toBe(chunk.active);
  expect((await read(id)).updated_at).toEqual(OLD);
  expect((await service.embedMissing(id, owner)).outcome).toBe("current");
  expect(bought).toHaveLength(2);
});

test("only a change to the save itself moves updated_at", async () => {
  const id = await oldSave(randomUUID());
  await sql`update bookmarks set search_document='x',search_document_version=0 where id=${id}`.execute(
    db,
  );
  expect((await read(id)).updated_at).toEqual(OLD);
  await sql`update bookmarks set user_note='mine' where id=${id}`.execute(db);
  expect((await read(id)).updated_at.getTime()).toBeGreaterThan(OLD.getTime());
});

test("the one-time backfill queues only the approved account, hidden until after the deploy", async () => {
  await sql`delete from bookmarks`.execute(db);
  await sql`delete from pgmq.q_bookmarks`.execute(db);
  const owner = randomUUID();
  const ids = [];
  for (let i = 0; i < 7; i++) ids.push(await oldSave(owner));
  await service.embedMissing(ids[0], owner);
  await oldSave(owner, null);
  await oldSave(randomUUID());
  await sql`delete from pgmq.q_bookmarks`.execute(db);

  const migration = readFileSync(
    join(
      __dirname,
      "../../../../../supabase/migrations/20261220000000_search_embedding_backfill.sql",
    ),
    "utf8",
  );
  await sql.raw(migration.slice(migration.indexOf("WITH missing AS"))).execute(db);
  const { rows } = await sql<{ message: any; delay: number }>`
    select message,round(extract(epoch from vt-enqueued_at))::int as delay
    from pgmq.q_bookmarks order by vt,msg_id`.execute(db);
  expect(rows.map((row) => row.message.data.bookmarkId).sort()).toEqual(
    ids.slice(1).sort(),
  );
  expect(rows.map((row) => row.delay)).toEqual([
    1800, 1800, 1800, 1800, 1800, 2400,
  ]);

  const handler = new SearchEmbeddingHandler(service);
  bought = [];
  for (const row of rows) {
    expect(handler.canHandle(row.message.type)).toBe(true);
    await handler.handle({ msg_id: 1, message: row.message } as any);
  }
  expect(bought).toHaveLength(6);
  await sql`delete from pgmq.q_bookmarks`.execute(db);
});

test("the retry queues each save the backfill gave up on once", async () => {
  await sql`delete from pgmq.q_bookmarks`.execute(db);
  await sql`delete from pgmq.a_bookmarks`.execute(db);
  const data = { bookmarkId: randomUUID(), userId: randomUUID() };
  for (const message of [
    { type: "search_embed_missing", data },
    { type: "search_embed_missing", data },
    { type: "search_index_repair", data },
  ])
    await sql`select pgmq.archive('bookmarks',(select * from pgmq.send('bookmarks',${JSON.stringify(message)}::jsonb)))`.execute(
      db,
    );
  await sql
    .raw(
      readFileSync(
        join(
          __dirname,
          "../../../../../supabase/migrations/20261221000000_search_embedding_retry.sql",
        ),
        "utf8",
      ),
    )
    .execute(db);
  const { rows } = await sql<{ message: any; delay: number }>`
    select message,round(extract(epoch from vt-enqueued_at))::int as delay
    from pgmq.q_bookmarks`.execute(db);
  expect(rows).toEqual([
    { message: { type: "search_embed_missing", data }, delay: 1800 },
  ]);
  await sql`delete from pgmq.q_bookmarks`.execute(db);
  await sql`delete from pgmq.a_bookmarks`.execute(db);
});

test("a malformed message is refused without a retry", async () => {
  await expect(
    new SearchEmbeddingHandler(service).handle({
      msg_id: 1,
      message: { type: "search_embed_missing", data: {} },
    } as any),
  ).rejects.toMatchObject({ shouldRetry: false });
});
