import { offlineFind } from "../search-offline";
import { globalSearchScope } from "../search-history";
import type { Bookmark } from "../api";
const bookmark = (n: number, values: Partial<Bookmark> = {}): Bookmark => ({
  id: `save-${n.toString().padStart(3, "0")}`,
  userId: "owner",
  sourceUrl: "https://example.com/café",
  title: "A saved idea",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  isArchived: false,
  isRead: false,
  ...values,
});
it("retains canonical online tag scopes offline and deduplicates folded vocabulary", () => {
  const records = [
    bookmark(1, {
      cosmicTags: ["Important", "IMPORTANT", "Cafe\u0301", "CAFÉ"],
    }),
  ];
  for (const tag of ["important", "café", "Cafe\u0301"]) {
    const result = offlineFind(
      "owner",
      { query: "saved", scope: { ...globalSearchScope(), tag } },
      records,
      "now",
    );
    expect(result.hits.map((hit) => hit.bookmarkId)).toEqual(["save-001"]);
    expect(result.tags.map((choice) => choice.id)).toEqual([
      "café",
      "important",
    ]);
  }
});
it("searches the full cached set with stable ordering and includes archived metadata", () => {
  const result = offlineFind(
    "owner",
    { query: "saved", scope: globalSearchScope() },
    Array.from({ length: 63 }, (_, n) => bookmark(n, { isArchived: n === 62 })),
    "2026-12-03",
  );
  expect(result.hits).toHaveLength(63);
  expect(result.hits.at(-1)?.bookmarkId).toBe("save-062");
});
it("rejects foreign owners and excludes notes/full bodies even in rich records", () => {
  const records = [
    bookmark(1, { userId: "foreign" }),
    bookmark(2, {
      title: "x",
      sourceUrl: "https://x.test",
      userNote: "saved",
      ...{ content: "saved", cosmicSummary: "saved" },
    }),
  ];
  expect(
    offlineFind(
      "owner",
      { query: "saved", scope: globalSearchScope() },
      records,
      "now",
    ).hits,
  ).toEqual([]);
});
it("keeps deliberate filters and discloses unknown constrained metadata", () => {
  const scope = {
    ...globalSearchScope(),
    collectionId: "parent",
    dateRange: "week" as const,
    readStatus: "unread" as const,
    archive: "active" as const,
  };
  const records = [
    bookmark(1, {
      collectionPath: [
        { id: "parent", name: "A" },
        { id: "child", name: "B" },
      ],
    }),
    bookmark(2),
    bookmark(3, {
      collectionPath: [{ id: "parent", name: "A" }],
      createdAt: "unknown",
    }),
  ];
  const result = offlineFind(
    "owner",
    { query: "saved", scope },
    records,
    "2026-12-03",
    Date.parse("2026-12-04"),
  );
  expect(result.hits.map((h) => h.bookmarkId)).toEqual(["save-001"]);
  expect(result.missingMetadata).toBe(2);
  expect(result.collections.find((c) => c.id === "child")?.path).toEqual([
    "A",
    "B",
  ]);
});
it("matches canonical Unicode metadata, brief and private description without indexing bodies", () => {
  const records = [
    bookmark(1, { title: "cafe\u0301" }),
    bookmark(2, {
      title: "x",
      sourceUrl: "https://x.test",
      cosmicBriefSummary: "café brief",
    }),
    bookmark(3, {
      title: "x",
      sourceUrl: "https://x.test",
      ...{ description: "café private" },
    }),
  ];
  expect(
    offlineFind(
      "owner",
      { query: "café", scope: globalSearchScope() },
      records,
      "now",
    ).hits,
  ).toHaveLength(3);
});
