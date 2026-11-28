import { Kysely, PostgresDialect, sql } from "kysely";
import { Pool } from "pg";
import { Database, NewBookmark } from "../../database/schema";
import { getTestDatabase, getTestDatabaseUrl } from "../../test-utils/database";
import { FeedRepositoryImpl } from "../../repositories/feed.repository";
import { BookmarkLikeRepositoryImpl } from "../../repositories/bookmark-like.repository";
import { DigestRepositoryImpl } from "../../repositories/digest.repository";
import { SocialRepositoryImpl } from "../../repositories/social.repository";
import { SocialServiceImpl } from "../../services/social.service";
import { FeedRankingServiceImpl } from "../../services/feed-ranking.service";

/**
 * headline-brief-home spec §8.4 and NFR-2/NFR-3, against the disposable
 * database: one query per page, live counts, viewer-scoped membership, and a
 * warm ranking cache that never serves an older like state.
 */

async function account(db: Kysely<Database>, handle: string): Promise<string> {
  const id = crypto.randomUUID();
  await sql`INSERT INTO auth.users(id,email) VALUES (${id}::uuid, ${`${id}@example.invalid`})`.execute(db);
  await db
    .insertInto("profiles")
    .values({ id, email: `${id}@example.invalid`, handle: `${handle}_${id.slice(0, 8)}`, name: handle })
    .onConflict((oc) => oc.column("id").doUpdateSet({ handle: `${handle}_${id.slice(0, 8)}`, name: handle }))
    .execute();
  return id;
}

async function save(db: Kysely<Database>, userId: string, values: Partial<NewBookmark> & { source_url: string }) {
  return db
    .insertInto("bookmarks")
    .values({ user_id: userId, processing_status: "completed", title: values.source_url, ...values })
    .returningAll()
    .executeTakeFirstOrThrow();
}

function countingDatabase(queries: string[]): Kysely<Database> {
  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString: getTestDatabaseUrl(), max: 1 }) }),
    log: (event) => {
      if (event.level === "query") queries.push(event.query.sql);
    },
  });
}

describe("FeedRepository.findPageLikeState", () => {
  it("returns live counts and the viewer's own membership in one query, omitting deleted subjects", async () => {
    const db = getTestDatabase();
    const viewer = await account(db, "viewer");
    const other = await account(db, "other");
    const author = await account(db, "author");
    const own = await save(db, viewer, { source_url: "https://own.example/a" });
    const published = await save(db, author, { source_url: "https://public.example/a", is_public: true, share_slug: author.slice(0, 12) });
    const sources = await Promise.all(
      [1, 2, 3].map((n) => save(db, viewer, { source_url: `https://source-${n}.example/a` }))
    );
    const digests = new DigestRepositoryImpl(db);
    const digest = await digests.create({
      userId: viewer,
      title: "Three saves agree",
      summary: "They agree.",
      keyPoints: [{ text: "One." }, { text: "Two." }],
      sourceBookmarkIds: sources.map((row) => row.id),
      coherence: 0.9,
      modelId: null,
      windowStart: new Date(Date.now() - 86_400_000),
      windowEnd: new Date(),
    });
    const likes = new BookmarkLikeRepositoryImpl(db);
    await likes.like(viewer, published.id);
    await likes.like(other, published.id);
    await likes.like(other, own.id);
    await digests.like(viewer, digest.id);
    const removed = await save(db, viewer, { source_url: "https://removed.example/a" });
    await db.deleteFrom("bookmarks").where("id", "=", removed.id).execute();

    const queries: string[] = [];
    const counted = countingDatabase(queries);
    try {
      const repository = new FeedRepositoryImpl(counted);
      const subjects = [
        { type: "bookmark" as const, id: own.id },
        { type: "digest" as const, id: digest.id },
        { type: "bookmark" as const, id: removed.id },
        { type: "bookmark" as const, id: published.id },
      ];

      const mine = await repository.findPageLikeState(viewer, subjects);
      expect(queries).toHaveLength(1);
      const byId = new Map(mine.map((state) => [`${state.type}:${state.id}`, state]));
      expect(byId.size).toBe(3);
      expect(byId.has(`bookmark:${removed.id}`)).toBe(false);
      expect(byId.get(`bookmark:${own.id}`)).toMatchObject({ likeCount: 1, isLikedByCurrentUser: false });
      expect(byId.get(`bookmark:${published.id}`)).toMatchObject({ likeCount: 2, isLikedByCurrentUser: true });
      expect(byId.get(`digest:${digest.id}`)).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });

      const theirs = await repository.findPageLikeState(other, subjects);
      expect(queries).toHaveLength(2);
      const theirsById = new Map(theirs.map((state) => [`${state.type}:${state.id}`, state]));
      expect(theirsById.get(`bookmark:${own.id}`)).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });
      expect(theirsById.get(`bookmark:${published.id}`)).toMatchObject({ likeCount: 2, isLikedByCurrentUser: true });
      expect(theirsById.get(`digest:${digest.id}`)).toMatchObject({ likeCount: 1, isLikedByCurrentUser: false });

      const onlyBookmarks = await repository.findPageLikeState(viewer, [{ type: "bookmark", id: own.id }]);
      expect(onlyBookmarks).toHaveLength(1);
      expect(queries).toHaveLength(3);

      expect(await repository.findPageLikeState(viewer, [])).toEqual([]);
      expect(queries).toHaveLength(3);
    } finally {
      await counted.destroy();
    }
  });
});

describe("warm feed pages and acknowledged likes", () => {
  it("serves current membership and counts from a cached head, a new instance and another viewer", async () => {
    const db = getTestDatabase();
    const viewer = await account(db, "viewer");
    const other = await account(db, "other");
    const author = await account(db, "author");
    await db.insertInto("follows").values([
      { follower_id: viewer, following_id: author },
      { follower_id: other, following_id: author },
    ]).execute();
    const published = await save(db, author, { source_url: "https://public.example/b", is_public: true, share_slug: author.slice(0, 12) });
    const sources = await Promise.all(
      [1, 2, 3].map((n) => save(db, viewer, { source_url: `https://warm-${n}.example/b` }))
    );
    const digests = new DigestRepositoryImpl(db);
    const digest = await digests.create({
      userId: viewer,
      title: "A coherent cluster",
      summary: "Three saves make one argument.",
      keyPoints: [{ text: "First." }, { text: "Second." }],
      sourceBookmarkIds: sources.map((row) => row.id),
      coherence: 0.9,
      modelId: null,
      windowStart: new Date(Date.now() - 86_400_000),
      windowEnd: new Date(),
    });
    const service = () =>
      new FeedRankingServiceImpl(new FeedRepositoryImpl(db), new SocialServiceImpl(new SocialRepositoryImpl(db)), "test");
    const find = (items: Awaited<ReturnType<FeedRankingServiceImpl["getFeed"]>>["items"]) => ({
      bookmark: items.find((item) => item.bookmark?.id === published.id)?.bookmark,
      digest: items.find((item) => item.digest?.id === digest.id)?.digest,
    });

    const feed = service();
    const cold = await feed.getFeed(viewer, { scope: "for_you", limit: 20 });
    expect(cold.metrics.cacheHit).toBe(false);
    expect(find(cold.items).bookmark).toMatchObject({ likeCount: 0, isLikedByCurrentUser: false });
    expect(find(cold.items).digest).toMatchObject({ likeCount: 0, isLikedByCurrentUser: false });

    await new BookmarkLikeRepositoryImpl(db).like(viewer, published.id);
    await digests.like(viewer, digest.id);

    const warm = await feed.getFeed(viewer, { scope: "for_you", limit: 20 });
    expect(warm.metrics.cacheHit).toBe(true);
    expect(find(warm.items).bookmark).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });
    expect(find(warm.items).digest).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });

    const following = await feed.getFeed(viewer, { scope: "following", limit: 20 });
    expect(find(following.items).bookmark).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });

    const fresh = await service().getFeed(viewer, { scope: "for_you", limit: 20 });
    expect(find(fresh.items).bookmark).toMatchObject({ likeCount: 1, isLikedByCurrentUser: true });

    const theirs = await feed.getFeed(other, { scope: "following", limit: 20 });
    expect(find(theirs.items).bookmark).toMatchObject({ likeCount: 1, isLikedByCurrentUser: false });

    await new BookmarkLikeRepositoryImpl(db).unlike(viewer, published.id);
    const after = await feed.getFeed(viewer, { scope: "for_you", limit: 20 });
    expect(after.metrics.cacheHit).toBe(true);
    expect(find(after.items).bookmark).toMatchObject({ likeCount: 0, isLikedByCurrentUser: false });
  });
});
