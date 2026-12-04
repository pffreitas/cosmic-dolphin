import { sql } from "kysely";
import { getTestDatabase, closeTestDatabase } from "../../test-utils/database";
import { FeedRepositoryImpl } from "../../repositories/feed.repository";
import {
  HomeSectionDefinition,
  HomeSectionsServiceImpl,
} from "../../services/home-sections.service";
import { FeedItem, HomeSectionKind } from "../../types";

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

    const { sections, failures } = await new HomeSectionsServiceImpl(new FeedRepositoryImpl(db)).getSections(viewer, now);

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

describe("the section registry", () => {
  const item = (id: string): FeedItem => ({ type: "own_save", bookmark: { id } as FeedItem["bookmark"] });
  const kind = (name: string) => name as HomeSectionKind;
  const repository = { findRecentSaves: async () => [] };

  it("keeps registry order, drops empty sections, and drops a failing one without failing the rest", async () => {
    const failure = new Error("shelf query failed");
    const definitions: HomeSectionDefinition[] = [
      { kind: kind("slow"), title: "Slow", load: () => new Promise((resolve) => setTimeout(() => resolve([item("s1"), item("s2")]), 20)) },
      { kind: kind("broken"), title: "Broken", load: async () => { throw failure; } },
      { kind: kind("empty"), title: "Empty", load: async () => [] },
      { kind: kind("fast"), title: "Fast", load: async () => [item("f1")] },
    ];

    const result = await new HomeSectionsServiceImpl(repository, definitions).getSections("viewer");

    expect(result.sections).toEqual([
      { kind: "slow", title: "Slow", items: [item("s1"), item("s2")] },
      { kind: "fast", title: "Fast", items: [item("f1")] },
    ]);
    expect(result.failures).toEqual([{ kind: "broken", error: failure }]);
  });
});
