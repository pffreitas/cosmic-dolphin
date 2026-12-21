import { Kysely, sql } from "kysely";
import { BaseRepository } from "./base.repository";
import {
  Bookmark as BookmarkRow,
  Database,
  FeedDigestRow,
  FeedFeedbackKind,
  FeedFeedbackRow,
  FeedImpressionItemType,
  FeedImpressionRow,
} from "../database/schema";
import { PublicProfileRow } from "./social.repository";
import { DigestSourceRow, mapDigestSources } from "./digest.repository";
import { DigestSource } from "../types";
import { FeedRankingConfigOverrides } from "../services/feed-ranking.config";

/**
 * Everything the ranker needs to read, and the one thing it writes.
 *
 * The division of labour with `FeedRankingService` is deliberate and worth
 * stating, because the spec chose it: **the ranking happens in the API, not in
 * the database**. This file fetches candidates and the raw material of each
 * signal; it never orders by score, never applies a weight, and never decides
 * what a user sees. That keeps the whole ranking testable without a database,
 * which is why the ranker's guarantees can be asserted at all.
 *
 * The one place that boundary bends is topic affinity. Cosine similarity
 * against a 1,536-dimension vector for 500 candidates is not something to do
 * in JavaScript over the wire, so `similarityFor` returns similarities rather
 * than embeddings. The *weighting* of that similarity still happens in the
 * service.
 */

/** A followed user's public save, with its author attached. */
export interface FollowedSaveRow {
  bookmark: BookmarkRow;
  author: PublicProfileRow;
}

/** One finished read, reduced to the facts the signals need from it. */
export interface FinishedReadRow {
  sourceUrl: string;
  readAt: Date;
  /** `metadata->>'readingTime'`, in minutes. Null when the pipeline never set one. */
  readingTime: number | null;
  /**
   * `cosmic_tags`. Topic affinity's fallback reads these: an account whose
   * saves have not been embedded yet still gets its heaviest signal from
   * something, rather than a flat 0.5 for every candidate.
   */
  tags: string[] | null;
}

/**
 * A digest eligible to appear in this user's feed, with the domains of the
 * saves it was built from.
 *
 * The domains ride along because the ranker needs them and a second query per
 * digest would be three queries to place three items. They are the *source*
 * domains, not the digest's own — a digest has no domain of its own, which is
 * also why it can never extend an author-diversity run.
 */
export interface EligibleDigestRow {
  digest: FeedDigestRow;
  /**
   * The `Built from` row, complete. Fetched with the candidate rather than
   * after the ordering, because a digest with no sources is not a digest that
   * may be rendered — carrying them from the start means the render path has
   * no branch in which they are missing.
   */
  sources: DigestSource[];
  sourceDomains: string[];
  /** `cosmic_tags` of the sources, deduplicated. Feeds topic affinity's fallback. */
  sourceTags: string[];
  likedByViewer: boolean;
}

/** A save the user made, whether or not they ever read it. */
export interface SaveOutcomeRow {
  sourceUrl: string;
  read: boolean;
}

/** What the novelty penalty looks back over. */
export interface RecentlyServedRow {
  bookmarkId: string;
  sourceUrl: string;
  tags: string[] | null;
  lastServedAt: Date;
}

/**
 * One piece of feedback, written from an item's overflow menu.
 *
 * Exactly one of the three targets is set, decided by `kind` — the SQL check
 * constraint holds that, so nothing downstream has to.
 */
export interface FeedFeedbackInput {
  kind: FeedFeedbackKind;
  bookmarkId?: string | null;
  domain?: string | null;
  topic?: string | null;
}

/** A tag the reader has been saving, and how many times, inside a window. */
export interface TopicCountRow {
  topic: string;
  count: number;
}

/** Someone the viewer follows, with their public output for a window. */
export interface FollowedPersonRow {
  profile: PublicProfileRow;
  savesInWindow: number;
}

/** How many people the viewer follows have engaged with a candidate. */
export interface SocialProofRow {
  bookmarkId: string;
  /** Followed users who reshared it into their own library. */
  reshares: number;
  /** Followed users who liked it. */
  likes: number;
}

/** One social subject on a returned feed page. */
export interface PageLikeSubject {
  type: "bookmark" | "digest";
  id: string;
}

/** Live like truth for one subject, scoped to one viewer. */
export interface PageLikeState extends PageLikeSubject {
  likeCount: number;
  isLikedByCurrentUser: boolean;
}

export interface FeedRepository {
  findOwnForYouCandidates(userId: string, options: { now: Date; windowSince: Date; seenDropAfter: number; limit: number }): Promise<{ primary: BookmarkRow[]; resurfaced: BookmarkRow[] }>;
  findPublicForYouCandidates(userId: string, options: { now: Date; since: Date; limit: number }): Promise<FollowedSaveRow[]>;
  findLiveForYouBookmarks(userId: string, ids: string[], now: Date): Promise<BookmarkRow[]>;
  findLiveForYouDigestIds(userId: string, ids: string[]): Promise<string[]>;

  /**
   * Own unread saves inside the window, newest first, capped.
   *
   * `is_private_link` rows are included: a private link is a save the pipeline
   * was told not to fetch, not a save the owner should stop seeing.
   */
  findOwnUnread(
    userId: string,
    since: Date,
    limit: number,
    now?: Date
  ): Promise<BookmarkRow[]>;

  /**
   * The viewer's own saves that a Home topic may count or show, newest first.
   * Every one of them, because a topic's count and rank need the whole library.
   */
  findTopicCandidates(userId: string): Promise<{ id: string; tags: string[] | null }[]>;

  /** Current rows for cached entries. Deleted rows, and others' saves that are no longer public, are absent. */
  findLiveState(userId: string, ids: string[]): Promise<BookmarkRow[]>;

  /** The images stored with each save's page. A save without any is absent. */
  findPageImages(bookmarkIds: string[]): Promise<Map<string, { url: string }[]>>;

  /**
   * Home's "Your last saves": the viewer's own saves, newest first, capped.
   *
   * Read and Later saves are included, because a save is a save. Archived
   * saves are not, and neither are saves still processing: Saving now owns
   * those.
   */
  findRecentSaves(userId: string, limit: number): Promise<BookmarkRow[]>;

  /**
   * Live counts and the viewer's own membership for one returned page, in one
   * query. A subject whose row no longer exists is absent from the result.
   */
  findPageLikeState(
    viewerId: string,
    subjects: PageLikeSubject[]
  ): Promise<PageLikeState[]>;

  /**
   * Public saves from the people the viewer follows, newest first, capped.
   *
   * Block filtering is *not* done here. Blocking drops both follow edges in
   * the same transaction, so a blocked author cannot be in this result to
   * begin with; the service still asks the social graph about each distinct
   * author it got back, once per author rather than once per item, because
   * "cannot be" is a weaker guarantee than "was checked".
   */
  findFollowedSaves(
    userId: string,
    since: Date,
    limit: number,
    forYou?: { now: Date; seenDropAfter: number }
  ): Promise<FollowedSaveRow[]>;

  /** The user's saves that are still being processed. Pinned, never ranked. */
  findPending(userId: string, limit: number, now?: Date, forYou?: boolean): Promise<BookmarkRow[]>;

  /**
   * Digests eligible for this user's feed, newest first.
   *
   * The third leg of the candidate set (docs/functional-spec/05-feed.md
   * § Ranking). A digest is built from the viewer's own library, so there is
   * no "followed digests" case: `user_id` is always the viewer, and a shared
   * digest reaches other people through its own link, not through their feed.
   */
  findEligibleDigests(
    userId: string,
    since: Date,
    limit: number,
    forYou?: boolean
  ): Promise<EligibleDigestRow[]>;

  /**
   * Cosine similarity between each candidate and the viewer's interest vector,
   * in one round trip.
   *
   * The interest vector is the mean embedding of everything the viewer
   * finished in the window — derived, never stored
   * (docs/functional-spec/07-data-model.md). Returns an empty map when the
   * viewer has finished nothing embeddable, which is the new-user case and not
   * an error: the service falls back to tag overlap.
   */
  similarityToInterestVector(
    userId: string,
    bookmarkIds: string[],
    since: Date
  ): Promise<Map<string, number>>;

  /** Finished reads in the window — source affinity and effort fit both read this. */
  findFinishedReads(userId: string, since: Date, limit: number): Promise<FinishedReadRow[]>;

  /**
   * The denominator of source affinity: saves made, and whether each was ever
   * read. A domain the user saves from constantly and never finishes must
   * score *lower* than one they save from rarely and always finish.
   */
  findSaveOutcomes(userId: string, limit: number): Promise<SaveOutcomeRow[]>;

  /** Engagement on candidates by people the viewer follows. Nothing global. */
  findSocialProof(
    userId: string,
    bookmarkIds: string[]
  ): Promise<SocialProofRow[]>;

  /** Impressions for the candidates in hand, keyed `${itemType}:${itemId}`. */
  findImpressions(
    userId: string,
    items: { itemType: FeedImpressionItemType; itemId: string }[]
  ): Promise<Map<string, FeedImpressionRow>>;

  /** The last n items served to this user, newest first. */
  findRecentlyServed(userId: string, limit: number): Promise<RecentlyServedRow[]>;

  /** Ids served since a moment — how a lost paging session avoids repeating itself. */
  findServedSince(userId: string, since: Date): Promise<string[]>;

  /**
   * Record a page of impressions. Upsert: one row per (person, item), the
   * counter incremented in place.
   */
  recordImpressions(
    userId: string,
    items: { itemType: FeedImpressionItemType; itemId: string }[]
  ): Promise<void>;

  /**
   * "They went in." Idempotent, and it never *un*-opens: `opened_at` is set
   * once, by the first open.
   */
  markOpened(
    userId: string,
    itemType: FeedImpressionItemType,
    itemId: string
  ): Promise<void>;

  /**
   * Everything this reader has told the feed — one query at the top of every
   * ranking.
   *
   * Read whole rather than filtered per candidate. The set is small (it grows
   * only when a person deliberately presses a menu item), and holding it in
   * memory is what lets the exclusion be applied to the candidate list *and*
   * to the fresh-save prepend path without a second round trip.
   */
  findFeedback(userId: string, limit: number): Promise<FeedFeedbackRow[]>;

  /**
   * Record one piece of feedback. Idempotent: the unique indexes make a
   * double-press one row, so `fewer_domain` counts opinions rather than
   * clicks.
   */
  recordFeedback(userId: string, input: FeedFeedbackInput): Promise<void>;

  /**
   * The tags on the reader's own saves inside a window, most-saved first —
   * Home's "Your topics this week".
   */
  findTopicsSince(
    userId: string,
    since: Date,
    limit: number
  ): Promise<TopicCountRow[]>;

  /**
   * People the viewer follows, with their **public** saves inside a window.
   *
   * Public only. The number is one anybody could reach by opening the
   * person's profile; counting their private library here would leak it an
   * integer at a time.
   */
  findFollowedPeople(
    userId: string,
    since: Date,
    limit: number
  ): Promise<FollowedPersonRow[]>;

  /**
   * The ranking overrides for this environment, or `null` when there is no row.
   *
   * A failure here returns `null` rather than throwing. The weights are a
   * tuning surface, and a tuning surface that can take the feed down when its
   * table is unreachable is worse than no tuning surface — the file values are
   * always a correct answer.
   */
  findRankingConfig(
    environment: string
  ): Promise<FeedRankingConfigOverrides | null>;
}

export class FeedRepositoryImpl
  extends BaseRepository
  implements FeedRepository
{
  constructor(db: Kysely<Database>) {
    super(db);
  }

  /**
   * True when nothing the viewer said excludes `b`. One condition per kind of
   * feedback: joined by OR in a single subquery, they made Postgres compare
   * every save with every feedback row.
   */
  private feedbackGuard(userId: string) {
    return sql`(NOT EXISTS (
        SELECT 1 FROM feed_feedback f
        WHERE f.user_id = ${userId} AND f.kind = 'not_interested' AND f.bookmark_id = b.id)
      AND (b.user_id = ${userId} OR NOT EXISTS (
        SELECT 1 FROM feed_feedback f JOIN bookmarks target ON target.id = f.bookmark_id
        WHERE f.user_id = ${userId} AND f.kind = 'not_interested'
          AND target.user_id <> ${userId} AND target.source_url = b.source_url))
      AND NOT ARRAY(SELECT lower(tag) FROM unnest(b.cosmic_tags) tag)
        && ARRAY(SELECT lower(f.topic) FROM feed_feedback f WHERE f.user_id = ${userId} AND f.kind = 'mute_topic'))`;
  }

  private ownGuard(userId: string, now: Date) {
    return sql`b.user_id = ${userId} AND b.read_at IS NULL AND NOT b.is_archived
      AND (b.later_until IS NULL OR b.later_until <= ${now})
      AND b.processing_status <> 'processing' AND ${this.feedbackGuard(userId)}`;
  }

  private sharedGuard(userId: string) {
    return sql`b.user_id <> ${userId} AND b.is_public AND NOT b.is_archived
      AND NOT b.is_private_link AND nullif(trim(b.share_slug), '') IS NOT NULL
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = b.user_id AND nullif(p.handle, '') IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE
        (blocker_id = ${userId} AND blocked_id = b.user_id) OR
        (blocked_id = ${userId} AND blocker_id = b.user_id))
      AND NOT EXISTS (SELECT 1 FROM bookmarks own WHERE own.user_id = ${userId} AND own.source_url = b.source_url)
      AND ${this.feedbackGuard(userId)}`;
  }

  async findOwnForYouCandidates(userId: string, options: { now: Date; windowSince: Date; seenDropAfter: number; limit: number }) {
    const primary = sql`(b.created_at >= ${options.windowSince} OR b.updated_at >= ${options.windowSince}
      OR b.processing_completed_at >= ${options.windowSince}
      OR (b.later_until >= ${options.windowSince} AND b.later_until <= ${options.now}))
      AND NOT EXISTS (SELECT 1 FROM feed_impressions i WHERE i.user_id = ${userId}
        AND i.item_type = 'bookmark' AND i.item_id = b.id AND i.opened_at IS NULL AND i.served_count >= ${options.seenDropAfter})`;
    const fetch = async (isPrimary: boolean) => (await sql<BookmarkRow>`SELECT b.* FROM bookmarks b
      WHERE ${this.ownGuard(userId, options.now)} AND ${isPrimary ? sql`coalesce((${primary}), false)` : sql`NOT coalesce((${primary}), false)`}
      ORDER BY b.created_at DESC, b.id DESC LIMIT ${options.limit}`.execute(this.db)).rows;
    const [current, resurfaced] = await Promise.all([fetch(true), fetch(false)]);
    return { primary: current, resurfaced };
  }

  async findPublicForYouCandidates(userId: string, options: { now: Date; since: Date; limit: number }): Promise<FollowedSaveRow[]> {
    const result = await sql<{ bookmark: BookmarkRow; author: PublicProfileRow }>`
      WITH representatives AS (
        SELECT DISTINCT ON (b.source_url) b.* FROM bookmarks b
        WHERE ${this.sharedGuard(userId)} AND b.processing_status = 'completed'
          AND nullif(trim(b.title), '') IS NOT NULL AND nullif(trim(b.cosmic_brief_summary), '') IS NOT NULL
          AND b.created_at >= ${options.since} AND b.created_at <= ${options.now}
        ORDER BY b.source_url, b.created_at DESC, b.id DESC
      )
      SELECT to_jsonb(b) AS bookmark, jsonb_build_object('id', p.id, 'handle', p.handle,
        'name', p.name, 'picture_url', p.picture_url, 'created_at', p.created_at) AS author
      FROM representatives b JOIN profiles p ON p.id = b.user_id
      ORDER BY b.created_at DESC, b.id DESC LIMIT ${options.limit}`.execute(this.db);
    return result.rows.map(({ bookmark, author }) => ({ bookmark: restoreBookmarkDates(bookmark), author: { ...author, created_at: new Date(author.created_at) } }));
  }

  async findLiveForYouBookmarks(userId: string, ids: string[], now: Date): Promise<BookmarkRow[]> {
    if (!ids.length) return [];
    return (await sql<BookmarkRow>`SELECT b.* FROM bookmarks b
      WHERE b.id = ANY(${ids}::uuid[]) AND ((b.user_id = ${userId} AND NOT b.is_archived
        AND b.read_at IS NULL AND (b.later_until IS NULL OR b.later_until <= ${now}) AND ${this.feedbackGuard(userId)}) OR
        (${this.sharedGuard(userId)} AND b.processing_status <> 'processing'))`.execute(this.db)).rows;
  }

  async findLiveForYouDigestIds(userId: string, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const result = await sql<{ id: string }>`SELECT d.id FROM feed_digests d
      WHERE d.user_id = ${userId} AND d.id = ANY(${ids}::uuid[])
      AND NOT EXISTS (SELECT 1 FROM bookmarks b WHERE b.id = ANY(d.source_bookmark_ids)
        AND NOT (${this.feedbackGuard(userId)}))`.execute(this.db);
    return result.rows.map(row => row.id);
  }

  async findOwnUnread(
    userId: string,
    since: Date,
    limit: number,
    now: Date = new Date()
  ): Promise<BookmarkRow[]> {
    return this.executeQuery(async () => {
      return await this.db
        .selectFrom("bookmarks")
        .selectAll()
        .where("user_id", "=", userId)
        .where("read_at", "is", null)
        .where(eb => eb.or([eb("later_until", "is", null), eb("later_until", "<=", now)]))
        .where("is_archived", "=", false)
        .where(eb => eb.or([
          eb("created_at", ">=", since), eb("updated_at", ">=", since),
          eb("processing_completed_at", ">=", since),
          eb.and([eb("later_until", ">=", since), eb("later_until", "<=", now)]),
        ]))
        // A save still in the pipeline is a `pending` item, which is pinned
        // rather than ranked — `findPending` owns it, and having it in both
        // sets would put the same bookmark on the page twice.
        .where("processing_status", "!=", "processing")
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(limit)
        .execute();
    }, "findOwnUnread");
  }

  async findRecentSaves(userId: string, limit: number): Promise<BookmarkRow[]> {
    return this.executeQuery(() => this.db
      .selectFrom("bookmarks")
      .selectAll()
      .where("user_id", "=", userId)
      .where("is_archived", "=", false)
      .where("processing_status", "!=", "processing")
      .orderBy("created_at", "desc")
      .orderBy("id", "desc")
      .limit(limit)
      .execute(), "findRecentSaves");
  }

  async findTopicCandidates(userId: string): Promise<{ id: string; tags: string[] | null }[]> {
    return this.executeQuery(async () => (await sql<{ id: string; tags: string[] | null }>`
      SELECT b.id, b.cosmic_tags AS tags FROM bookmarks b
      WHERE b.user_id = ${userId} AND NOT b.is_archived AND b.processing_status = 'completed'
        AND b.processing_failure_code IS NULL AND NOT b.is_private_link AND ${this.feedbackGuard(userId)}
      ORDER BY b.created_at DESC, b.id DESC`.execute(this.db)).rows, "findTopicCandidates");
  }

  async findLiveState(userId: string, ids: string[]): Promise<BookmarkRow[]> {
    if (!ids.length) return [];
    return this.db.selectFrom("bookmarks").selectAll().where("id", "in", ids)
      .where((eb) => eb.or([eb("user_id", "=", userId), eb("is_public", "=", true)])).execute();
  }

  async findPageImages(bookmarkIds: string[]): Promise<Map<string, { url: string }[]>> {
    const images = new Map<string, { url: string }[]>();
    if (!bookmarkIds.length) return images;
    const pages = await this.executeQuery(() => this.db
      .selectFrom("scraped_url_contents")
      .select(["bookmark_id", "images"])
      .where("bookmark_id", "in", bookmarkIds)
      .where("images", "is not", null)
      .execute(), "findPageImages");
    // The schema allows a save more than one stored page.
    for (const page of pages) images.set(page.bookmark_id, [...(images.get(page.bookmark_id) ?? []), ...page.images]);
    return images;
  }

  async findPageLikeState(
    viewerId: string,
    subjects: PageLikeSubject[]
  ): Promise<PageLikeState[]> {
    const bookmarkIds = subjects.filter((s) => s.type === "bookmark").map((s) => s.id);
    const digestIds = subjects.filter((s) => s.type === "digest").map((s) => s.id);
    if (bookmarkIds.length === 0 && digestIds.length === 0) return [];

    return this.executeQuery(async () => {
      const bookmarks = this.db
        .selectFrom("bookmarks as b")
        .select((eb) => [
          sql<PageLikeSubject["type"]>`'bookmark'`.as("type"),
          "b.id as id",
          "b.like_count as like_count",
          eb
            .exists(
              eb
                .selectFrom("bookmark_likes as l")
                .select(sql`1`.as("one"))
                .whereRef("l.bookmark_id", "=", "b.id")
                .where("l.user_id", "=", viewerId)
            )
            .as("liked"),
        ])
        .where((eb) => (bookmarkIds.length ? eb("b.id", "in", bookmarkIds) : eb.lit(false)))
        .where((eb) => eb.or([eb("b.user_id", "=", viewerId), eb("b.is_public", "=", true)]));
      const digests = this.db
        .selectFrom("feed_digests as d")
        .select((eb) => [
          sql<PageLikeSubject["type"]>`'digest'`.as("type"),
          "d.id as id",
          "d.like_count as like_count",
          eb
            .exists(
              eb
                .selectFrom("feed_digest_likes as l")
                .select(sql`1`.as("one"))
                .whereRef("l.digest_id", "=", "d.id")
                .where("l.user_id", "=", viewerId)
            )
            .as("liked"),
        ])
        .where((eb) => (digestIds.length ? eb("d.id", "in", digestIds) : eb.lit(false)));

      const rows = await bookmarks.unionAll(digests).execute();
      return rows.map((row) => ({
        type: row.type,
        id: row.id,
        likeCount: Number(row.like_count),
        isLikedByCurrentUser: Boolean(row.liked),
      }));
    }, "findPageLikeState");
  }

  async findFollowedSaves(
    userId: string,
    since: Date,
    limit: number,
    forYou?: { now: Date; seenDropAfter: number }
  ): Promise<FollowedSaveRow[]> {
    if (forYou) {
      const rows = await sql<BookmarkRow>`SELECT b.* FROM bookmarks b
        WHERE ${this.sharedGuard(userId)} AND b.created_at >= ${since}
          AND b.processing_status <> 'processing'
          AND EXISTS (SELECT 1 FROM follows WHERE follower_id = ${userId} AND following_id = b.user_id)
          AND NOT EXISTS (SELECT 1 FROM feed_impressions i WHERE i.user_id = ${userId}
            AND i.item_id = b.id AND i.item_type = 'bookmark' AND i.opened_at IS NULL
            AND i.served_count >= ${forYou.seenDropAfter})
        ORDER BY b.created_at DESC, b.id DESC LIMIT ${limit}`.execute(this.db);
      const authors = rows.rows.length ? await this.db.selectFrom("profiles").selectAll().where("id", "in", rows.rows.map(b => b.user_id)).execute() : [];
      return rows.rows.map(bookmark => ({ bookmark, author: authors.find(p => p.id === bookmark.user_id)! }));
    }
    return this.executeQuery(async () => {
      const rows = await this.db
        .selectFrom("bookmarks")
        .innerJoin("follows", "follows.following_id", "bookmarks.user_id")
        .innerJoin("profiles", "profiles.id", "bookmarks.user_id")
        .selectAll("bookmarks")
        .select([
          "profiles.id as author_id",
          "profiles.handle as author_handle",
          "profiles.name as author_name",
          "profiles.picture_url as author_picture_url",
          "profiles.created_at as author_created_at",
        ])
        .where("follows.follower_id", "=", userId)
        // The three conditions that make a save public, matching
        // `idx_bookmarks_public_recent` exactly so the partial index is usable.
        .where("bookmarks.is_public", "=", true)
        .where("bookmarks.is_archived", "=", false)
        .where("bookmarks.created_at", ">=", since)
        .orderBy("bookmarks.created_at", "desc")
        .orderBy("bookmarks.id", "desc")
        .limit(limit)
        .execute();

      return rows.map((row) => {
        const {
          author_id,
          author_handle,
          author_name,
          author_picture_url,
          author_created_at,
          ...bookmark
        } = row as typeof row & Record<string, unknown>;

        return {
          bookmark: bookmark as unknown as BookmarkRow,
          author: {
            id: author_id,
            handle: author_handle,
            name: author_name,
            picture_url: author_picture_url,
            created_at: author_created_at,
          },
        };
      });
    }, "findFollowedSaves");
  }

  async findPending(userId: string, limit: number, now: Date = new Date(), forYou = false): Promise<BookmarkRow[]> {
    if (forYou) return (await sql<BookmarkRow>`SELECT b.* FROM bookmarks b
      WHERE b.user_id = ${userId} AND NOT b.is_archived AND b.read_at IS NULL
        AND b.processing_status = 'processing' AND (b.later_until IS NULL OR b.later_until <= ${now})
        AND ${this.feedbackGuard(userId)} ORDER BY b.created_at DESC, b.id DESC LIMIT ${limit}`.execute(this.db)).rows;
    return this.executeQuery(async () => {
      return await this.db
        .selectFrom("bookmarks")
        .selectAll()
        .where("user_id", "=", userId)
        .where("is_archived", "=", false)
        .where("processing_status", "=", "processing")
        .where(eb => eb.or([eb("later_until", "is", null), eb("later_until", "<=", now)]))
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(limit)
        .execute();
    }, "findPending");
  }

  async findEligibleDigests(
    userId: string,
    since: Date,
    limit: number,
    forYou?: boolean
  ): Promise<EligibleDigestRow[]> {
    return this.executeQuery(async () => {
      const digests = await this.db
        .selectFrom("feed_digests")
        .selectAll()
        .where("user_id", "=", userId)
        .where("created_at", ">=", since)
        .$if(!!forYou, query => query.where(sql<boolean>`NOT EXISTS (
          SELECT 1 FROM bookmarks b WHERE b.id = ANY(feed_digests.source_bookmark_ids)
          AND NOT (${this.feedbackGuard(userId)})
        )`))
        .orderBy("created_at", "desc")
        .limit(limit)
        .execute();

      if (digests.length === 0) return [];

      // Two queries for the whole page: every source of every digest, and the
      // viewer's likes across them. Not one query per digest — the digest
      // spacing rule means there are at most three of these, and it would
      // still be the wrong shape at three.
      const sourceIds = [
        ...new Set(digests.flatMap((row) => row.source_bookmark_ids ?? [])),
      ];

      const [sources, likes] = await Promise.all([
        this.db
          .selectFrom("bookmarks")
          .select(["id", "title", "source_url", "metadata", "cosmic_tags"])
          .where("id", "in", sourceIds)
          .execute(),
        this.db
          .selectFrom("feed_digest_likes")
          .select("digest_id")
          .where("user_id", "=", userId)
          .where(
            "digest_id",
            "in",
            digests.map((row) => row.id)
          )
          .execute(),
      ]);

      const byId = new Map(sources.map((row) => [row.id, row]));
      const liked = new Set(likes.map((row) => row.digest_id));

      return digests.map((digest) => {
        const domains = new Set<string>();
        const tags = new Set<string>();

        for (const id of digest.source_bookmark_ids ?? []) {
          const source = byId.get(id);
          if (!source) continue;
          const domain = domainOfUrl(source.source_url);
          if (domain) domains.add(domain);
          for (const tag of source.cosmic_tags ?? []) tags.add(tag);
        }

        return {
          digest,
          sources: mapDigestSources(
            digest.source_bookmark_ids ?? [],
            sources as DigestSourceRow[]
          ),
          sourceDomains: [...domains],
          sourceTags: [...tags],
          likedByViewer: liked.has(digest.id),
        };
      });
    }, "findEligibleDigests");
  }

  async similarityToInterestVector(
    userId: string,
    bookmarkIds: string[],
    since: Date
  ): Promise<Map<string, number>> {
    if (bookmarkIds.length === 0) return new Map();

    return this.executeQuery(async () => {
      // Three CTEs and one distance operator.
      //
      // `interest` is the mean of the mean: every finished bookmark
      // contributes one vector, whatever its length, so a 40-chunk essay does
      // not outvote a 3-chunk note. `candidate` is the same per-bookmark mean
      // for the rows being ranked.
      //
      // The whole thing produces nothing rather than failing when the viewer
      // has finished nothing embeddable — the cross join with `interest` sees
      // a null vector, the filter removes it, and the result set is empty,
      // which the service reads as "no interest vector yet".
      //
      // **`AS MATERIALIZED` is load-bearing, not decoration.** Without it the
      // planner is free to drive the `finished` join from `text_chunks` and
      // filter afterwards — a sequential scan of every embedded chunk in the
      // instance to build one reader's vector, which is exactly the cost that
      // would force this onto a nightly job. Pinning the small user-scoped id
      // list first makes every join below it an index lookup:
      // `idx_scraped_url_contents_bookmark_id`,
      // `idx_content_chunks_scraped_content`, and `text_chunks`' primary key.
      const result = await sql<{ bookmark_id: string; similarity: number }>`
        WITH finished_ids AS MATERIALIZED (
          SELECT id
          FROM bookmarks
          WHERE user_id = ${userId}
            AND read_at IS NOT NULL
            AND read_at >= ${since}
        ),
        finished AS (
          SELECT AVG(tc.embedding) AS embedding
          FROM finished_ids b
          JOIN scraped_url_contents suc ON suc.bookmark_id = b.id
          JOIN content_chunks cc ON cc.scraped_content_id = suc.id
          JOIN text_chunks tc ON tc.chunk_id = cc.id
          WHERE tc.embedding IS NOT NULL
          GROUP BY b.id
        ),
        interest AS (
          SELECT AVG(embedding) AS embedding FROM finished
        ),
        candidate_ids AS MATERIALIZED (
          SELECT unnest(${bookmarkIds}::uuid[]) AS id
        ),
        candidate AS (
          SELECT suc.bookmark_id AS bookmark_id, AVG(tc.embedding) AS embedding
          FROM candidate_ids ci
          JOIN scraped_url_contents suc ON suc.bookmark_id = ci.id
          JOIN content_chunks cc ON cc.scraped_content_id = suc.id
          JOIN text_chunks tc ON tc.chunk_id = cc.id
          WHERE tc.embedding IS NOT NULL
          GROUP BY suc.bookmark_id
        )
        SELECT
          candidate.bookmark_id::text AS bookmark_id,
          1 - (candidate.embedding <=> interest.embedding) AS similarity
        FROM candidate, interest
        WHERE interest.embedding IS NOT NULL
      `.execute(this.db);

      const map = new Map<string, number>();
      for (const row of result.rows) {
        const value = Number(row.similarity);
        if (Number.isFinite(value)) map.set(row.bookmark_id, value);
      }
      return map;
    }, "similarityToInterestVector");
  }

  async findFinishedReads(
    userId: string,
    since: Date,
    limit: number
  ): Promise<FinishedReadRow[]> {
    return this.executeQuery(async () => {
      const rows = await this.db
        .selectFrom("bookmarks")
        .select(["source_url", "read_at", "cosmic_tags"])
        .select(sql<string | null>`metadata->>'readingTime'`.as("reading_time"))
        .where("user_id", "=", userId)
        .where("read_at", "is not", null)
        .where("read_at", ">=", since)
        .orderBy("read_at", "desc")
        .limit(limit)
        .execute();

      return rows.map((row) => ({
        sourceUrl: row.source_url,
        readAt: row.read_at as Date,
        readingTime: toFiniteNumber(row.reading_time),
        tags: row.cosmic_tags,
      }));
    }, "findFinishedReads");
  }

  async findSaveOutcomes(
    userId: string,
    limit: number
  ): Promise<SaveOutcomeRow[]> {
    return this.executeQuery(async () => {
      const rows = await this.db
        .selectFrom("bookmarks")
        .select(["source_url", "read_at"])
        .where("user_id", "=", userId)
        .orderBy("created_at", "desc")
        .limit(limit)
        .execute();

      return rows.map((row) => ({
        sourceUrl: row.source_url,
        read: row.read_at !== null,
      }));
    }, "findSaveOutcomes");
  }

  async findSocialProof(
    userId: string,
    bookmarkIds: string[]
  ): Promise<SocialProofRow[]> {
    if (bookmarkIds.length === 0) return [];

    return this.executeQuery(async () => {
      // Both halves are scoped to people the viewer follows. Nothing here
      // counts the world: a global count would be a popularity signal, and
      // docs/functional-spec/05-feed.md forbids one.
      const result = await sql<{
        bookmark_id: string;
        reshares: string;
        likes: string;
      }>`
        WITH ids AS (SELECT unnest(${bookmarkIds}::uuid[]) AS id),
        followed AS (
          SELECT following_id AS id FROM follows WHERE follower_id = ${userId}
        )
        SELECT
          ids.id::text AS bookmark_id,
          (SELECT count(*) FROM bookmarks r
             JOIN followed ON followed.id = r.user_id
            WHERE r.saved_from_bookmark_id = ids.id) AS reshares,
          (SELECT count(*) FROM bookmark_likes l
             JOIN followed ON followed.id = l.user_id
            WHERE l.bookmark_id = ids.id) AS likes
        FROM ids
      `.execute(this.db);

      return result.rows.map((row) => ({
        bookmarkId: row.bookmark_id,
        reshares: Number(row.reshares ?? 0),
        likes: Number(row.likes ?? 0),
      }));
    }, "findSocialProof");
  }

  async findImpressions(
    userId: string,
    items: { itemType: FeedImpressionItemType; itemId: string }[]
  ): Promise<Map<string, FeedImpressionRow>> {
    if (items.length === 0) return new Map();

    return this.executeQuery(async () => {
      const ids = [...new Set(items.map((item) => item.itemId))];

      const rows = await this.db
        .selectFrom("feed_impressions")
        .selectAll()
        .where("user_id", "=", userId)
        .where("item_id", "in", ids)
        .execute();

      return new Map(
        rows.map((row) => [impressionKey(row.item_type, row.item_id), row])
      );
    }, "findImpressions");
  }

  async findRecentlyServed(
    userId: string,
    limit: number
  ): Promise<RecentlyServedRow[]> {
    return this.executeQuery(async () => {
      const rows = await this.db
        .selectFrom("feed_impressions")
        .innerJoin("bookmarks", "bookmarks.id", "feed_impressions.item_id")
        .select([
          "bookmarks.id as id",
          "bookmarks.source_url as source_url",
          "bookmarks.cosmic_tags as cosmic_tags",
          "feed_impressions.last_served_at as last_served_at",
        ])
        .where("feed_impressions.user_id", "=", userId)
        .where("feed_impressions.item_type", "=", "bookmark")
        .orderBy("feed_impressions.last_served_at", "desc")
        .limit(limit)
        .execute();

      return rows.map((row) => ({
        bookmarkId: row.id,
        sourceUrl: row.source_url,
        tags: row.cosmic_tags,
        lastServedAt: row.last_served_at,
      }));
    }, "findRecentlyServed");
  }

  async findServedSince(userId: string, since: Date): Promise<string[]> {
    return this.executeQuery(async () => {
      const rows = await this.db
        .selectFrom("feed_impressions")
        .select("item_id")
        .where("user_id", "=", userId)
        .where("last_served_at", ">=", since)
        .execute();

      return rows.map((row) => row.item_id);
    }, "findServedSince");
  }

  async recordImpressions(
    userId: string,
    items: { itemType: FeedImpressionItemType; itemId: string }[]
  ): Promise<void> {
    if (items.length === 0) return;

    await this.executeQuery(async () => {
      const seen = new Set<string>();
      const values = [];

      for (const item of items) {
        const key = impressionKey(item.itemType, item.itemId);
        if (seen.has(key)) continue;
        seen.add(key);
        values.push({
          user_id: userId,
          item_type: item.itemType,
          item_id: item.itemId,
        });
      }

      await this.db
        .insertInto("feed_impressions")
        .values(values)
        // Increment in place. A read-then-write would race with the same
        // user's other tab and lose counts, which would quietly turn seen
        // decay off for exactly the people who read on two devices.
        .onConflict((oc) =>
          oc.columns(["user_id", "item_type", "item_id"]).doUpdateSet({
            served_count: sql`feed_impressions.served_count + 1`,
            last_served_at: sql`now()`,
          })
        )
        .execute();
    }, "recordImpressions");
  }

  async markOpened(
    userId: string,
    itemType: FeedImpressionItemType,
    itemId: string
  ): Promise<void> {
    await this.executeQuery(async () => {
      await this.db
        .insertInto("feed_impressions")
        .values({
          user_id: userId,
          item_type: itemType,
          item_id: itemId,
          // Opening something the feed never served is possible — the library,
          // a shared link, a search result — and it still means "they went
          // in". The row is created rather than skipped so the open is not
          // lost if the feed shows the item later.
          served_count: 0,
          opened_at: new Date(),
        })
        .onConflict((oc) =>
          oc
            .columns(["user_id", "item_type", "item_id"])
            .doUpdateSet({ opened_at: sql`COALESCE(feed_impressions.opened_at, now())` })
        )
        .execute();
    }, "markOpened");
  }

  async findFeedback(
    userId: string,
    limit: number
  ): Promise<FeedFeedbackRow[]> {
    return this.executeQuery(async () => {
      return await this.db
        .selectFrom("feed_feedback")
        .selectAll()
        .where("user_id", "=", userId)
        // Newest first, so the cap — which exists only so one pathological
        // account cannot make every ranking unbounded — keeps the opinions a
        // reader most recently expressed rather than their oldest ones.
        .orderBy("created_at", "desc")
        .limit(limit)
        .execute();
    }, "findFeedback");
  }

  async recordFeedback(
    userId: string,
    input: FeedFeedbackInput
  ): Promise<void> {
    await this.executeQuery(async () => {
      await this.db
        .insertInto("feed_feedback")
        .values({
          user_id: userId,
          kind: input.kind,
          bookmark_id: input.bookmarkId ?? null,
          domain: input.domain ?? null,
          topic: input.topic ?? null,
        })
        // The three partial unique indexes make this idempotent. Saying "not
        // interested" twice is one opinion; `fewer_domain` counts opinions,
        // and a double-click must not be able to manufacture a second one.
        .onConflict((oc) => oc.doNothing())
        .execute();
    }, "recordFeedback");
  }

  async findTopicsSince(
    userId: string,
    since: Date,
    limit: number
  ): Promise<TopicCountRow[]> {
    return this.executeQuery(async () => {
      const result = await sql<{ topic: string; count: string }>`
        SELECT lower(tag) AS topic, count(*) AS count
        FROM bookmarks b, unnest(b.cosmic_tags) AS tag
        WHERE b.user_id = ${userId}
          AND b.is_archived = false
          AND b.created_at >= ${since}
        GROUP BY lower(tag)
        ORDER BY count(*) DESC, lower(tag) ASC
        LIMIT ${limit}
      `.execute(this.db);

      return result.rows.map((row) => ({
        topic: row.topic,
        count: Number(row.count ?? 0),
      }));
    }, "findTopicsSince");
  }

  async findFollowedPeople(
    userId: string,
    since: Date,
    limit: number
  ): Promise<FollowedPersonRow[]> {
    return this.executeQuery(async () => {
      // A LEFT JOIN LATERAL rather than a correlated subquery per row, and
      // ordered by output rather than by follow date: the rail's question is
      // "who has been publishing", and someone the reader followed two years
      // ago who posted twice this week is a better answer than someone they
      // followed yesterday who posted nothing.
      const rows = await this.db
        .selectFrom("follows")
        .innerJoin("profiles", "profiles.id", "follows.following_id")
        .select([
          "profiles.id as id",
          "profiles.handle as handle",
          "profiles.name as name",
          "profiles.picture_url as picture_url",
          "profiles.created_at as created_at",
        ])
        .select(
          sql<string>`(
            SELECT count(*) FROM bookmarks pb
             WHERE pb.user_id = profiles.id
               AND pb.is_public = true
               AND pb.is_archived = false
               AND pb.created_at >= ${since}
          )`.as("saves_in_window")
        )
        .where("follows.follower_id", "=", userId)
        .orderBy("saves_in_window", "desc")
        .orderBy("follows.created_at", "desc")
        .limit(limit)
        .execute();

      return rows.map((row) => ({
        profile: {
          id: row.id,
          handle: row.handle,
          name: row.name,
          picture_url: row.picture_url,
          created_at: row.created_at,
        },
        savesInWindow: Number(row.saves_in_window ?? 0),
      }));
    }, "findFollowedPeople");
  }

  async findRankingConfig(
    environment: string
  ): Promise<FeedRankingConfigOverrides | null> {
    try {
      const row = await this.db
        .selectFrom("feed_ranking_config")
        .select(["weights", "parameters"])
        .where("environment", "=", environment)
        .executeTakeFirst();

      if (!row) return null;

      return { weights: row.weights, parameters: row.parameters };
    } catch {
      // Deliberately swallowed — see the interface. The caller falls back to
      // the compiled-in values, which is the correct ranking, not a degraded
      // one.
      return null;
    }
  }
}

export function impressionKey(
  itemType: FeedImpressionItemType,
  itemId: string
): string {
  return `${itemType}:${itemId}`;
}

/** Bare host, no `www.`, never throws. Mirrors the ranker's own `domainOf`. */
function domainOfUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function toFiniteNumber(value: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function restoreBookmarkDates(row: BookmarkRow): BookmarkRow {
  return {
    ...row,
    created_at: new Date(row.created_at), updated_at: new Date(row.updated_at),
    read_at: row.read_at ? new Date(row.read_at) : null,
    later_until: row.later_until ? new Date(row.later_until) : null,
    processing_started_at: row.processing_started_at ? new Date(row.processing_started_at) : null,
    processing_completed_at: row.processing_completed_at ? new Date(row.processing_completed_at) : null,
    capture_queued_at: row.capture_queued_at ? new Date(row.capture_queued_at) : null,
  };
}
