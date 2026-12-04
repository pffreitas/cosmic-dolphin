/** Disposable SQL proof. No truncation, external API traffic, or performance comparison. */
import { Kysely, PostgresDialect, sql, type CompiledQuery } from "kysely";
import { Pool } from "pg";
import type { Database } from "../packages/shared/src/database/schema";
import { FeedRepositoryImpl } from "../packages/shared/src/repositories/feed.repository";
import { FeedRankingServiceImpl } from "../packages/shared/src/services/feed-ranking.service";
import { SocialRepositoryImpl } from "../packages/shared/src/repositories/social.repository";
import { SocialServiceImpl } from "../packages/shared/src/services/social.service";

const connectionString = "postgres://postgres:postgres@127.0.0.1:5433/postgres";
const pool = new Pool({ connectionString });
const captured: CompiledQuery[] = [];
const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }), log: event => {
  if (event.level === "query" && /SELECT b\.\* FROM bookmarks b|WITH representatives/.test(event.query.sql)) captured.push(event.query);
} });
const owner = crypto.randomUUID();
const author = crypto.randomUUID();
const other = crypto.randomUUID();
const users = [owner, author, other];
const now = new Date();
try {
  for (const id of users) await sql`INSERT INTO auth.users(id,email) VALUES (${id}::uuid, ${id + "@example.invalid"})`.execute(db);
  await db.updateTable("profiles").set({ handle: "proof" + author.slice(0, 8) }).where("id", "=", author).execute();
  await db.updateTable("profiles").set({ handle: "proof" + other.slice(0, 8) }).where("id", "=", other).execute();
  const own = await db.insertInto("bookmarks").values(Array.from({ length: 602 }, (_, index) => ({
    user_id: owner, source_url: `https://availability-proof.invalid/${index}`, title: "Unread proof",
    processing_status: "completed" as const, created_at: new Date(now.getTime() - index * 1000), updated_at: new Date(now.getTime() - index * 1000),
  }))).returningAll().execute();
  await db.insertInto("feed_feedback").values(own.slice(0, 601).map(row => ({ user_id: owner, bookmark_id: row.id, kind: "not_interested" as const }))).execute();
  const repo = new FeedRepositoryImpl(db);
  const partitions = await repo.findOwnForYouCandidates(owner, { now, windowSince: new Date(now.getTime() - 90 * 86400000), seenDropAfter: 5, limit: 1 });
  if (partitions.primary[0]?.id !== own[601].id || partitions.resurfaced.length) throw new Error("pre-cap own availability failed");
  const publicRow = { source_url: "https://availability-public.invalid/duplicate", title: "Public proof", cosmic_brief_summary: "Ready reading", processing_status: "completed" as const, is_public: true };
  await db.insertInto("bookmarks").values([
    { ...publicRow, user_id: author, share_slug: author.slice(0, 12) }, { ...publicRow, user_id: other, share_slug: other.slice(0, 12) },
  ]).execute();
  const publicRows = await repo.findPublicForYouCandidates(owner, { now: new Date(now.getTime() + 1000), since: new Date(now.getTime() - 30 * 86400000), limit: 1 });
  if (publicRows.length !== 1) throw new Error("public distinct cap failed");
  const plans = [];
  for (const query of captured.slice(0, 3)) {
    const plan = await pool.query("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + query.sql, [...query.parameters]);
    plans.push({ sql: query.sql, parameterCount: query.parameters.length, plan: plan.rows[0]["QUERY PLAN"] });
  }
  const timings = [];
  for (let run = 0; run < 5; run++) {
    await db.deleteFrom("feed_impressions").where("user_id", "=", owner).execute();
    const ranker = new FeedRankingServiceImpl(repo, new SocialServiceImpl(new SocialRepositoryImpl(db)), "test");
    const coldStart = performance.now(); const cold = await ranker.getFeed(owner, { now, limit: 1 }); const coldMs = performance.now() - coldStart;
    const warmStart = performance.now(); const warm = await ranker.getFeed(owner, { now, limit: 1 }); const warmMs = performance.now() - warmStart;
    if (cold.items[0].bookmark?.id !== own[601].id || warm.items[0].bookmark?.id !== own[601].id) throw new Error("ranked supply failed");
    timings.push({ run, coldMs, warmMs, coldItems: cold.items.length, warmItems: warm.items.length });
  }
  console.log(JSON.stringify({ claim: "Fixture observations only; no production latency, speedup, or bounded SQL scan claim. Both modes include retrieval, live validation and impression writes; cold also scores. Database buffers are warmed by setup and EXPLAIN. Shared host load is uncontrolled.", fixture: { dismissedOwn: 601, eligibleOwn: 1, duplicatePublic: 2, cap: 1 }, timings, plans }, null, 2));
} finally {
  for (const id of users) await sql`DELETE FROM auth.users WHERE id = ${id}::uuid AND email = ${id + "@example.invalid"}`.execute(db);
  await db.destroy();
}
