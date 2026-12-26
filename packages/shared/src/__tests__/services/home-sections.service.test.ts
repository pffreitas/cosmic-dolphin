import { sql } from "kysely";
import { getTestDatabase, closeTestDatabase } from "../../test-utils/database";
import { FeedRepositoryImpl } from "../../repositories/feed.repository";
import { NewBookmark } from "../../database/schema";
import { HomeSectionsServiceImpl } from "../../services/home-sections.service";
import { HomeSection } from "../../types";

const users: string[] = [];
afterAll(async () => {
  const db = getTestDatabase();
  for (const id of users) await sql`DELETE FROM auth.users WHERE id = ${id}::uuid`.execute(db);
  await closeTestDatabase();
});

async function reader() {
  const db = getTestDatabase();
  const id = crypto.randomUUID();
  users.push(id);
  await sql`INSERT INTO auth.users(id,email) VALUES (${id}::uuid, ${id + "@example.invalid"})`.execute(db);
  return id;
}

const MINUTE = 60_000;

describe("Your last saves", () => {
  it("is the viewer's own saves, newest first, capped at 15, read and Later included", async () => {
    const db = getTestDatabase();
    const viewer = await reader();
    const other = await reader();
    const now = new Date();
    const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * MINUTE);

    const eligible = await db.insertInto("bookmarks").values(
      Array.from({ length: 16 }, (_, index) => ({
        user_id: viewer,
        source_url: `https://saves.example/${index}`,
        title: `Save ${index}`,
        processing_status: "completed" as const,
        created_at: at(10 + index * 10),
        updated_at: at(10 + index * 10),
        read_at: index === 1 ? at(1) : null,
        later_until: index === 2 ? new Date(now.getTime() + 24 * 60 * MINUTE) : null,
      }))
    ).returning(["id", "created_at"]).execute();
    await db.insertInto("bookmarks").values([
      { user_id: viewer, source_url: "https://archived.example/a", processing_status: "completed", is_archived: true, created_at: at(1), updated_at: at(1) },
      { user_id: viewer, source_url: "https://processing.example/a", processing_status: "processing", created_at: at(2), updated_at: at(2) },
      { user_id: other, source_url: "https://other.example/a", processing_status: "completed", is_public: true, created_at: at(3), updated_at: at(3) },
    ]).execute();

    const { sections, failures } = await new HomeSectionsServiceImpl(new FeedRepositoryImpl(db)).getSections(viewer);

    expect(failures).toEqual([]);
    expect(sections.map(({ kind, title }) => ({ kind, title }))).toEqual([{ kind: "recent_saves", title: "Your last saves" }]);
    const items = sections[0].items;
    const expected = [...eligible]
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .slice(0, 15)
      .map((row) => row.id);
    expect(items.map((item) => item.bookmark!.id)).toEqual(expected);
    expect(items.every((item) => item.type === "own_save" && item.bookmark!.userId === viewer)).toBe(true);
    expect(items.some((item) => item.rankingReason !== undefined || item.actor !== undefined)).toBe(false);
    expect(items.find((item) => item.bookmark!.id === eligible[1].id)!.bookmark!.isRead).toBe(true);
    expect(items.find((item) => item.bookmark!.id === eligible[2].id)!.bookmark!.laterUntil).toBeInstanceOf(Date);
  });

  it("breaks a created_at tie by id, newest id first", async () => {
    const db = getTestDatabase();
    const viewer = await reader();
    const created = new Date();
    const rows = await db.insertInto("bookmarks").values(
      ["a", "b", "c"].map((name) => ({
        user_id: viewer,
        source_url: `https://tie.example/${name}`,
        processing_status: "completed" as const,
        created_at: created,
        updated_at: created,
      }))
    ).returning("id").execute();

    const { sections } = await new HomeSectionsServiceImpl(new FeedRepositoryImpl(db)).getSections(viewer);

    expect(sections[0].items.map((item) => item.bookmark!.id)).toEqual(rows.map((row) => row.id).sort().reverse());
  });

  it("is omitted for a reader with nothing eligible", async () => {
    const db = getTestDatabase();
    const viewer = await reader();
    await db.insertInto("bookmarks").values({ user_id: viewer, source_url: "https://only.example/archived", processing_status: "completed", is_archived: true }).execute();

    expect(await new HomeSectionsServiceImpl(new FeedRepositoryImpl(db)).getSections(viewer)).toEqual({ sections: [], failures: [] });
  });
});

describe("topic sections", () => {
  const HERO = "https://cdn.example.com/hero.jpg";

  /** Saves for one viewer, newest first, one minute apart. */
  async function library(viewer: string, rows: Partial<NewBookmark>[]) {
    const now = Date.now();
    return getTestDatabase().insertInto("bookmarks").values(rows.map((row, index) => ({
      user_id: viewer, source_url: `https://topic.example/${viewer}/${index}`, title: `Save ${index}`,
      processing_status: "completed" as const, created_at: new Date(now - index * MINUTE), ...row,
    }))).returning("id").execute().then((saved) => saved.map((row) => row.id));
  }
  const sections = (viewer: string) => new HomeSectionsServiceImpl(new FeedRepositoryImpl(getTestDatabase())).getSections(viewer, { topics: true });
  const idsOf = (section: HomeSection) => section.items.map((item) => item.bookmark!.id);
  const memory = (count: number, extra: Partial<NewBookmark> = {}) => Array.from({ length: count }, () => ({ cosmic_tags: ["ai-memory"], ...extra }));

  it("opens with 5 recent saves and bases AI Memory on all 8 matches (FR-5)", async () => {
    const viewer = await reader();
    const ids = await library(viewer, [...memory(2), {}, {}, {}, ...memory(6, { read_at: new Date() })]);

    const { sections: [recent, topic, ...rest], failures } = await sections(viewer);

    expect(failures).toEqual([]);
    expect(rest).toEqual([]);
    expect(idsOf(recent)).toEqual(ids.slice(0, 5));
    expect(recent).not.toHaveProperty("topic");
    expect(recent).not.toHaveProperty("matchingCount");
    expect(topic).toMatchObject({ kind: "topic", title: "AI Memory", topic: "ai-memory", matchingCount: 8 });
    expect(idsOf(topic)).toEqual(ids.slice(5));
  });

  it("puts a multi-tag save on one shelf only", async () => {
    const viewer = await reader();
    const ids = await library(viewer, [...Array(5).fill({}), ...Array(3).fill({ cosmic_tags: ["rust", "systems"] }), ...Array(3).fill({ cosmic_tags: ["rust"] }), ...Array(2).fill({ cosmic_tags: ["systems"] })]);
    const { sections: [, rust, systems] } = await sections(viewer);
    expect([rust.topic, rust.matchingCount, idsOf(rust)]).toEqual(["rust", 6, ids.slice(5, 11)]);
    expect([systems.topic, systems.matchingCount, idsOf(systems)]).toEqual(["systems", 5, ids.slice(11)]);
  });

  it("neither counts nor shows archived, unfinished, failed, private, dismissed, muted or other people's saves", async () => {
    const viewer = await reader();
    const stranger = await reader();
    const db = getTestDatabase();
    const ids = await library(viewer, [
      ...Array(5).fill({}), ...memory(4),
      ...memory(1, { is_archived: true }), ...memory(1, { processing_status: "processing" }), ...memory(1, { processing_status: "idle" }),
      ...memory(1, { processing_status: "failed" }), ...memory(1, { processing_failure_code: "paywall" }), ...memory(1, { is_private_link: true }),
      ...memory(1), { cosmic_tags: ["ai-memory", "Crypto"] }, ...Array(6).fill({ cosmic_tags: ["crypto"] }),
    ]);
    await library(stranger, memory(6, { is_public: true }));
    await db.insertInto("feed_feedback").values([
      { user_id: viewer, kind: "not_interested", bookmark_id: ids[15] },
      { user_id: viewer, kind: "mute_topic", topic: "crypto" },
    ]).execute();

    const result = await sections(viewer);

    expect(result.sections.slice(1).map((section) => [section.topic, section.matchingCount, idsOf(section)])).toEqual([["ai-memory", 4, ids.slice(5, 9)]]);
  });

  it("sends leads and heroes from one image lookup, and only with topics", async () => {
    const viewer = await reader();
    const db = getTestDatabase();
    const paired = { cosmic_tags: ["ai-memory"], home_headline: "A headline", home_opener: "An opener.", metadata: { openGraph: { image: HERO } } };
    const ids = await library(viewer, Array(8).fill(paired));
    await db.insertInto("scraped_url_contents").values(ids.map((id) => ({ bookmark_id: id, title: "Page", content: "Body", metadata: {}, images: JSON.stringify([{ url: HERO, alt: "" }]) as any }))).execute();
    const repository = new FeedRepositoryImpl(db);
    const lookup = jest.spyOn(repository, "findPageImages");
    const service = new HomeSectionsServiceImpl(repository);

    const { sections: shown } = await service.getSections(viewer, { topics: true });

    expect(shown.flatMap((section) => section.items).map((item) => [item.lead, item.image])).toEqual(Array(8).fill([{ headline: "A headline", opener: "An opener." }, HERO]));
    expect(lookup).toHaveBeenCalledTimes(1);
    const { sections: [legacy] } = await service.getSections(viewer);
    expect(legacy.items.map((item) => Object.keys(item))).toEqual(Array(8).fill(["type", "bookmark"]));
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["findTopicCandidates", "topic", ["recent_saves"]],
    ["findLiveState", "topic", ["recent_saves"]],
    ["findRecentSaves", "recent_saves", ["topic"]],
  ] as const)("keeps the other sections when %s fails", async (method, kind, kept) => {
    const viewer = await reader();
    await library(viewer, memory(8));
    const repository = new FeedRepositoryImpl(getTestDatabase());
    const failure = new Error("statement timeout");
    jest.spyOn(repository, method).mockRejectedValue(failure);

    const result = await new HomeSectionsServiceImpl(repository).getSections(viewer, { topics: true });

    expect(result.sections.map((section) => section.kind)).toEqual(kept);
    expect(result.failures).toEqual([{ kind, error: failure }]);
  });
});
