import { sql } from "kysely";
import { getTestDatabase, closeTestDatabase } from "../../test-utils/database";
import { FeedRepositoryImpl } from "../../repositories/feed.repository";
import { FeedRankingServiceImpl } from "../../services/feed-ranking.service";
import { SocialRepositoryImpl } from "../../repositories/social.repository";
import { SocialServiceImpl } from "../../services/social.service";
const users: string[] = [];
afterAll(async () => { const db = getTestDatabase(); for (const id of users) await sql`DELETE FROM auth.users WHERE id = ${id}::uuid`.execute(db); await closeTestDatabase(); });
it("warm ranked feed rechecks own snoozes and replaces a completed pending row without stale content", async () => {
  const db = getTestDatabase(); const user = crypto.randomUUID(); users.push(user);
  await sql`INSERT INTO auth.users(id,email) VALUES (${user}::uuid, ${user + "@example.invalid"})`.execute(db);
  const repo = new FeedRepositoryImpl(db);
  const feed = new FeedRankingServiceImpl(repo, new SocialServiceImpl(new SocialRepositoryImpl(db)), "test");
  const now = (await sql<{ now: Date }>`SELECT now() AS now`.execute(db)).rows[0].now;
  const rows = await db.insertInto("bookmarks").values([
    { user_id: user, source_url: "https://null.example/item", processing_status: "completed", title: "Ready" },
    { user_id: user, source_url: "https://pending.example/item", processing_status: "processing", title: "Pending" },
    { user_id: user, source_url: "https://future.example/item", processing_status: "completed", later_until: new Date(now.getTime() + 1000) },
  ]).returningAll().execute();
  const [ready, pending, future] = rows;
  const first = await feed.getFeed(user, { scope: "for_you", limit: 15, now });
  expect(first.items.map(item => item.bookmark?.id).sort()).toEqual([ready.id, pending.id].sort());
  await db.updateTable("bookmarks").set({ later_until: new Date(now.getTime() + 3600000) }).where("id", "=", ready.id).execute();
  await db.updateTable("bookmarks").set({ processing_status: "completed", title: "Completed late", cosmic_brief_summary: "Fresh pipeline brief", processing_completed_at: new Date(now.getTime() + 2000) }).where("id", "=", pending.id).execute();
  const refreshed = await feed.getFeed(user, { scope: "for_you", limit: 15, now: new Date(now.getTime() + 2000) });
  expect(refreshed.metrics.cacheHit).toBe(false);
  expect(refreshed.items.map(item => item.bookmark?.id).sort()).toEqual([pending.id, future.id].sort());
  const completed = refreshed.items.find(item => item.bookmark?.id === pending.id)!;
  expect(completed.type).toBe("own_save");
  expect(completed.bookmark?.title).toBe("Completed late");
  expect(completed.bookmark?.cosmicBriefSummary).toBe("Fresh pipeline brief");
});
it("Unread remains own newest-first when an older snooze elapses on a warm head", async () => {
  const db = getTestDatabase(); const user = crypto.randomUUID(); users.push(user);
  await sql`INSERT INTO auth.users(id,email) VALUES (${user}::uuid, ${user + "@example.invalid"})`.execute(db);
  const now = (await sql<{ now: Date }>`SELECT now() AS now`.execute(db)).rows[0].now;
  const rows = await db.insertInto("bookmarks").values([
    { user_id: user, source_url: "https://new.example/item", processing_status: "completed", created_at: new Date(now.getTime() - 1000), updated_at: new Date(now.getTime() - 1000) },
    { user_id: user, source_url: "https://old.example/item", processing_status: "completed", created_at: new Date(now.getTime() - 86400000), updated_at: new Date(now.getTime() - 86400000), later_until: new Date(now.getTime() + 1000) },
  ]).returningAll().execute();
  const feed = new FeedRankingServiceImpl(new FeedRepositoryImpl(db), new SocialServiceImpl(new SocialRepositoryImpl(db)), "test");
  expect((await feed.getFeed(user, { scope: "unread", now })).items.map(item => item.bookmark?.id)).toEqual([rows[0].id]);
  expect((await feed.getFeed(user, { scope: "unread", now: new Date(now.getTime() + 2000) })).items.map(item => item.bookmark?.id)).toEqual(rows.map(row => row.id));
});

async function reader() {
  const db = getTestDatabase(); const id = crypto.randomUUID(); users.push(id);
  await sql`INSERT INTO auth.users(id,email) VALUES (${id}::uuid, ${id + "@example.invalid"})`.execute(db);
  await db.updateTable("profiles").set({ handle: `reader${id.replace(/-/g, "").slice(0, 16)}` }).where("id", "=", id).execute();
  return id;
}
function ranker() {
  const db = getTestDatabase();
  return new FeedRankingServiceImpl(new FeedRepositoryImpl(db), new SocialServiceImpl(new SocialRepositoryImpl(db)), "test");
}
it("recovers old and repeatedly served own reading, reserving limit one ahead of pending", async () => {
  const db = getTestDatabase(); const user = await reader(); const now = new Date();
  const old = new Date(now.getTime() - 200 * 86400000);
  const [saved] = await db.insertInto("bookmarks").values({ user_id: user, source_url: "https://old.example/recover", title: "Old reading", processing_status: "completed", created_at: old, updated_at: old }).returningAll().execute();
  await db.insertInto("feed_impressions").values({ user_id: user, item_type: "bookmark", item_id: saved.id, served_count: 12 }).execute();
  await db.insertInto("bookmarks").values({ user_id: user, source_url: "https://pending.example/reserve", processing_status: "processing" }).execute();
  const feed = ranker(); const page = await feed.getFeed(user, { now, limit: 1 });
  expect(page.items.map(item => item.bookmark?.id)).toEqual([saved.id]);
  expect(page.items[0].rankingReason).toContain("haven't marked this read");
  expect(page.metrics.tierCounts).toEqual({ primary: 0, resurfaced: 1, public: 0 });
  await db.updateTable("bookmarks").set({ read_at: now }).where("id", "=", saved.id).execute();
  const tail = await feed.getFeed(user, { now, limit: 1, cursor: page.nextCursor! });
  expect(tail.items.every(item => item.type === "pending")).toBe(true);
  expect(tail.nextCursor).toBeNull();
  const expired = await feed.getFeed(user, { now: new Date(now.getTime() + 86400000), cursor: page.nextCursor! });
  expect(expired.items).toEqual([]); expect(expired.nextCursor).toBeNull();
});
it("applies complete dismissal before caps and keeps own partitions disjoint", async () => {
  const db = getTestDatabase(); const user = await reader(); const now = new Date();
  const rows = await db.insertInto("bookmarks").values(Array.from({ length: 602 }, (_, index) => ({ user_id: user, source_url: `https://dismissed.example/${index}`, processing_status: "completed" as const, created_at: new Date(now.getTime() - index * 1000), updated_at: new Date(now.getTime() - index * 1000) }))).returningAll().execute();
  await db.insertInto("feed_feedback").values(rows.slice(0, 601).map(row => ({ user_id: user, kind: "not_interested" as const, bookmark_id: row.id }))).execute();
  const repo = new FeedRepositoryImpl(db);
  const found = await repo.findOwnForYouCandidates(user, { now, windowSince: new Date(now.getTime() - 86400000), seenDropAfter: 5, limit: 1 });
  expect(found.primary.map(row => row.id)).toEqual([rows[601].id]); expect(found.resurfaced).toEqual([]);
  expect((await ranker().getFeed(user, { now, limit: 1 })).items[0].bookmark?.id).toBe(rows[601].id);
});
it("selects one public identity, suppresses library identities in every state, and rechecks privacy", async () => {
  const db = getTestDatabase(); const user = await reader(); const author = await reader(); const otherAuthor = await reader(); const now = new Date();
  const pub = (url: string) => ({ user_id: author, source_url: url, is_public: true, share_slug: crypto.randomUUID().slice(0, 12), title: "Public reading", cosmic_brief_summary: "Ready brief", processing_status: "completed" as const });
  const rows = await db.insertInto("bookmarks").values([pub("https://public.example/read"), pub("https://public.example/available"), { ...pub("https://public.example/available"), user_id: otherAuthor }]).returningAll().execute();
  await db.insertInto("bookmarks").values({ user_id: user, source_url: rows[0].source_url, read_at: now, is_archived: true }).execute();
  const repo = new FeedRepositoryImpl(db);
  const found = await repo.findPublicForYouCandidates(user, { now: new Date(now.getTime() + 1000), since: new Date(now.getTime() - 86400000), limit: 1 });
  expect(found).toHaveLength(1); expect(found[0].bookmark.source_url).toBe(rows[1].source_url);
  const feed = ranker(); const page = await feed.getFeed(user, { now: new Date(now.getTime() + 1000), limit: 1 });
  expect(page.items[0].bookmark?.shareSlug).toBeTruthy(); expect(page.items[0].rankingReason).toBe("Recently shared publicly.");
  await db.updateTable("bookmarks").set({ is_public: false }).where("user_id", "in", [author, otherAuthor]).execute();
  expect((await feed.getFeed(user, { now: new Date(now.getTime() + 1000), limit: 1 })).items).toEqual([]);
});
it("warm limit changes create a new reserved head while issued continuation positions stay finite", async () => {
  const db = getTestDatabase(); const user = await reader(); const now = new Date();
  await db.insertInto("bookmarks").values([
    { user_id: user, source_url: "https://limit.example/pending", processing_status: "processing" },
    { user_id: user, source_url: "https://limit.example/ready", processing_status: "completed" },
  ]).execute();
  const feed = ranker(); const wide = await feed.getFeed(user, { now, limit: 2 });
  const narrow = await feed.getFeed(user, { now, limit: 1 });
  expect(narrow.items[0].type).toBe("own_save");
  expect(narrow.nextCursor?.session).not.toBe(wide.nextCursor?.session);
  const tail = await feed.getFeed(user, { now, limit: 1, cursor: narrow.nextCursor! });
  expect(tail.items[0].type).toBe("pending"); expect(tail.nextCursor).toBeNull();
});
