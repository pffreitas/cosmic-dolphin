/**
 * NFR-1 and NFR-2 of docs/specs/2026-12-20-home-feed.md, over HTTP against the
 * disposable test database. It adds one user with 10,000 saves and 300 tags,
 * and removes that user again.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres NODE_ENV=test \
 *     BASELINE_SHARED=/path/to/an/older/packages/shared/dist \
 *     bun apps/api/scripts/home-stream-performance.ts
 *
 * NFR-2 compares the feed page with the one from BASELINE_SHARED. Both sides
 * use the same rows and the same route, and alternate request by request. To
 * build it, extract `git archive <commit> packages/shared` somewhere, link this
 * checkout's node_modules folders into it, and run `bunx tsc` there.
 */
import { strict as assert } from "node:assert";
import Fastify from "fastify";
import { sql } from "kysely";
import * as current from "@cosmic-dolphin/shared";
import { selectTopicShelves } from "../../../packages/shared/dist/services/home-topics.js";
import { registerFeedRoutes } from "../src/routes/feed";

const SAVES = 10_000, TAGS = 300, WARMUP = 20;
const SAMPLES = Number(process.env.SAMPLES ?? 200);
/** Three quarters dismissals, one quarter muted topics. */
const FEEDBACK = Number(process.env.FEEDBACK_ROWS ?? 40);

const url = new URL(process.env.DATABASE_URL!);
assert.equal(url.host, "127.0.0.1:5433");
assert.equal(process.env.NODE_ENV, "test");
assert(process.env.BASELINE_SHARED, "BASELINE_SHARED must point at the older build to compare with");
const baseline: typeof current = await import(process.env.BASELINE_SHARED);

const user = crypto.randomUUID();
const db = current.createDatabase(url.toString());
const spent: Record<string, number[]> = {};

async function arm(shared: typeof current) {
  const pool = shared.createDatabase(url.toString());
  const repository = new shared.FeedRepositoryImpl(pool);
  const feed = new shared.FeedRankingServiceImpl(repository, new shared.SocialServiceImpl(new shared.SocialRepositoryImpl(pool)), "test");
  const app = Fastify();
  await registerFeedRoutes(app, { feed, homeSections: new shared.HomeSectionsServiceImpl(repository) }, async (request) => { request.userId = user; }, false);
  const address = await app.listen({ port: 0, host: "127.0.0.1" });
  const get = async (path: string) => {
    const started = performance.now();
    const response = await fetch(address + path);
    const text = await response.text();
    const ms = performance.now() - started;
    assert.equal(response.status, 200);
    return { ms, text, body: JSON.parse(text) };
  };
  return { feed, repository, get, close: async () => { await app.close(); await pool.destroy(); } };
}

async function seed() {
  await sql`INSERT INTO auth.users(id, email) VALUES (${user}::uuid, ${`${user}@example.invalid`})`.execute(db);
  await db.transaction().execute(async (trx) => {
    await sql`SELECT setseed(0.42)`.execute(trx);
    await sql`
      INSERT INTO bookmarks (user_id, source_url, title, metadata, cosmic_tags, cosmic_brief_summary, cosmic_summary, cosmic_key_points,
        home_headline, home_opener, processing_status, is_archived, is_private_link, read_at, created_at, updated_at)
      SELECT ${user}::uuid, 'https://site-' || n % 400 || '.example/article-' || n, 'A stored title for article number ' || n,
        jsonb_build_object('readingTime', 5, 'openGraph', jsonb_build_object('site_name', 'Site ' || n % 400, 'description', repeat('Description. ', 15),
          'image', 'https://cdn.example/' || n || '/image-0.jpg', 'favicon', 'https://cdn.example/favicon.ico')),
        ARRAY(SELECT DISTINCT 'tag-' || floor(${TAGS} * power(random(), 1.7))::int FROM generate_series(1, 3) WHERE n > 0),
        repeat('Brief sentence. ', 14), repeat('A paragraph of the full brief. ', 100), '["One point","Another point","A third point"]',
        'Headline for article ' || n, 'An opener that adds a detail to article ' || n || '.',
        (CASE WHEN n % 33 = 0 THEN 'failed' ELSE 'completed' END)::bookmark_processing_status, n % 20 = 0, n % 50 = 0,
        CASE WHEN n % 3 = 0 THEN now() END, now() - n * interval '1 hour', now() - n * interval '1 hour'
      FROM generate_series(1, ${SAVES}::int) n`.execute(trx);
    await sql`
      INSERT INTO scraped_url_contents (bookmark_id, title, content, metadata, images)
      SELECT id, title, repeat('Readable page text. ', 50), '{}', (SELECT jsonb_agg(jsonb_build_object('url', replace(metadata->'openGraph'->>'image', 'image-0', 'image-' || i), 'alt', repeat('alt ', 10))) FROM generate_series(0, 19) i)
      FROM bookmarks WHERE user_id = ${user}::uuid`.execute(trx);
    await sql`
      INSERT INTO feed_feedback (user_id, kind, bookmark_id)
      SELECT ${user}::uuid, 'not_interested', id FROM bookmarks WHERE user_id = ${user}::uuid ORDER BY created_at LIMIT ${Math.floor(FEEDBACK * 0.75)}`.execute(trx);
    await sql`
      INSERT INTO feed_feedback (user_id, kind, topic)
      SELECT ${user}::uuid, 'mute_topic', 'tag-' || ${TAGS} - i FROM generate_series(1, ${Math.ceil(FEEDBACK * 0.25)}::int) i`.execute(trx);
  });
  await sql`ANALYZE bookmarks, scraped_url_contents, feed_feedback`.execute(db);
}

const at = (samples: number[], share: number) => [...samples].sort((a, b) => a - b)[Math.ceil(share * samples.length) - 1];
const summary = (samples: number[]) => {
  const blocks = Array.from({ length: 5 }, (_, i) => at(samples.slice((i * samples.length) / 5, ((i + 1) * samples.length) / 5), 0.95));
  const round = (ms: number) => Number(ms.toFixed(1));
  return { n: samples.length, p50: round(at(samples, 0.5)), p95: round(at(samples, 0.95)), max: round(Math.max(...samples)), p95PerBlockOf5: blocks.map(round) };
};

const head = await arm(current);
const base = await arm(baseline);
try {
  await seed();
  const { count, tags } = (await sql<{ count: number; tags: number }>`SELECT (SELECT count(*)::int FROM bookmarks WHERE user_id = ${user}::uuid) AS count, (SELECT count(DISTINCT tag)::int FROM bookmarks, unnest(cosmic_tags) tag WHERE user_id = ${user}::uuid) AS tags`.execute(db)).rows[0];
  assert.equal(count, SAVES);
  assert.equal(tags, TAGS);

  const sections: number[] = [];
  let shelves: unknown;
  for (let i = -WARMUP; i < SAMPLES; i++) {
    const { ms, body } = await head.get("/feed/sections?include=topics");
    assert.deepEqual(body.sections.map((section: any) => [section.kind, section.items.length]), [["recent_saves", 5], ["topic", 9], ["topic", 9], ["topic", 9]]);
    assert(body.sections.flatMap((section: any) => section.items).some((item: any) => item.image && item.lead));
    shelves = body.sections.slice(1).map((section: any) => [section.topic, section.matchingCount]);
    if (i >= 0) sections.push(ms);
  }

  // Without `include`, both builds answer with the same bytes.
  assert.equal((await head.get("/feed/sections")).text, (await base.get("/feed/sections")).text);

  const cold = { head: [] as number[], base: [] as number[] }, warm = { head: [] as number[], base: [] as number[] };
  let heroes = 0;
  for (let i = -WARMUP; i < SAMPLES; i++) {
    for (const side of i % 2 ? (["head", "base"] as const) : (["base", "head"] as const)) {
      const { feed, get } = side === "head" ? head : base;
      await db.deleteFrom("feed_impressions").where("user_id", "=", user).execute();
      feed.invalidate(user);
      const first = await get("/bookmarks/feed?limit=20");
      const second = await get(`/bookmarks/feed?limit=20&cursor=${encodeURIComponent(first.body.nextCursor)}`);
      for (const { body } of [first, second]) {
        assert.equal(body.items.length, 20);
        const shown = body.items.filter((item: any) => item.image).length;
        if (side === "head") { assert(shown > 0); heroes += shown; } else assert.equal(shown, 0);
      }
      if (i >= 0) { cold[side].push(first.ms); warm[side].push(second.ms); }
    }
  }

  // A separate, unreported pass, so the timers do not slow the samples above.
  for (const method of ["findTopicCandidates", "findRecentSaves", "findLiveState", "findPageImages"] as const) {
    const original = head.repository[method].bind(head.repository) as (...args: any[]) => Promise<unknown>;
    (head.repository as any)[method] = async (...args: any[]) => {
      const started = performance.now();
      try { return await original(...args); } finally { (spent[method] ??= []).push(performance.now() - started); }
    };
  }
  const total: number[] = [];
  for (let i = 0; i < 30; i++) total.push((await head.get("/feed/sections?include=topics")).ms);
  const candidates = await head.repository.findTopicCandidates(user);
  const started = performance.now();
  for (let i = 0; i < 30; i++) selectTopicShelves(candidates, []);
  const selection = (performance.now() - started) / 30;

  const p95Delta = (pair: { head: number[]; base: number[] }) => Number((at(pair.head, 0.95) - at(pair.base, 0.95)).toFixed(1));
  const report = {
    saves: count, tags, feedbackRows: FEEDBACK, candidates: candidates.length, shelves, warmup: WARMUP, heroesSeen: heroes,
    "NFR-1 sections with topics (ms)": summary(sections),
    "NFR-2 first page, ranked from scratch (ms)": { head: summary(cold.head), base: summary(cold.base), p95Delta: p95Delta(cold) },
    "NFR-2 next page, cached ranking (ms)": { head: summary(warm.head), base: summary(warm.base), p95Delta: p95Delta(warm) },
    "where a sections request goes, p50 (ms)": { request: at(total, 0.5).toFixed(1), ...Object.fromEntries(Object.entries(spent).map(([name, ms]) => [name, at(ms, 0.5).toFixed(1)])), selectTopicShelves: selection.toFixed(1) },
  };
  console.log(JSON.stringify(report, null, 2));
  assert(at(sections, 0.95) <= 250, "NFR-1 missed");
  assert(p95Delta(cold) <= 30 && p95Delta(warm) <= 30, "NFR-2 missed");
} finally {
  await head.close();
  await base.close();
  await sql`DELETE FROM auth.users WHERE id = ${user}::uuid`.execute(db);
  await db.deleteFrom("bookmarks").where("user_id", "=", user).execute();
  await db.destroy();
}
