import { randomUUID } from "node:crypto";
import { NoObjectGeneratedError } from "ai";
import type { AI } from "../../ai";
import { BookmarkRepositoryImpl } from "../../repositories/bookmark.repository";
import { BookmarkProcessingRepositoryImpl } from "../../repositories/bookmark-processing.repository";
import { CollectionRepositoryImpl } from "../../repositories/collection.repository";
import { ContentChunkRepositoryImpl } from "../../repositories/content-chunk.repository";
import { BookmarkServiceImpl } from "../../services/bookmark.service";
import { BookmarkProcessorServiceImpl, type BookmarkProcessOptions } from "../../services/bookmark.processor.service";
import type { EmbeddingService } from "../../services/embedding.service";
import type { WebScrapingService } from "../../services/web-scraping.service";
import { closeTestDatabase, getTestDatabase } from "../../test-utils/database";

const db = getTestDatabase();
const repository = new BookmarkRepositoryImpl(db);
afterAll(closeTestDatabase);

const HERO = "https://cdn.example.com/spy-hero.jpg";
const PAIR = { headline: "An agent took a route it had never seen", opener: "It reached a remembered goal through doors that had always been shut." };
const OLD = { home_headline: "An earlier headline", home_opener: "An earlier opener." };
const EMPTY = { home_headline: null, home_opener: null };
const RETRY: BookmarkProcessOptions = { phase: "summarise", resume: true };

const ok = (lead: { headline: string; opener: string }) => ({
  contentStatus: "ok", unusableReason: null, title: "Grid-like representations", brief: "Agents navigated by grid codes.",
  overview: "The agent used grid codes.", keyPoints: ["Doors opened"], sections: [], ...lead,
});
const unusable = { ...ok(PAIR), contentStatus: "unusable", unusableReason: "paywall" };
const incomplete = () => new NoObjectGeneratedError({ message: "incomplete", text: JSON.stringify(PAIR), response: {} as any, usage: {} as any, finishReason: "length" });

/** Runs the real pipeline and database with only the model, the page and the vectors faked. */
async function run(answers: unknown[], options: BookmarkProcessOptions = {}, stored: Partial<typeof OLD> = {}, linked = false) {
  const owner = randomUUID();
  const row = await repository.create({ user_id: owner, source_url: `https://example.com/${owner}`, title: "Grid-like representations", metadata: { titleOrigin: "pipeline" }, ...stored });
  const page = {
    title: "Grid-like representations", content: "<article><p>Agents navigated by grid codes through new doors.</p></article>",
    metadata: {
      openGraph: { image: HERO, ...(linked ? { site_name: "X (formerly Twitter)" } : {}) },
      extraction: { status: "complete", provider: linked ? "fxtwitter" : "direct", ...(linked ? { linked: { url: "https://essay.example.org/a", status: "complete" } } : {}) },
    },
    images: [{ url: HERO, alt: "" }], links: [],
  };
  const calls: string[] = [];
  const ai = {
    newSession: async () => ({ sessionID: "session", refID: row.id }),
    generateObjectWithUsage: async ({ schema }: any) => {
      const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
      const fields = schema.shape ?? {};
      if ("contentStatus" in fields) {
        calls.push("overview" in fields ? "summary" : "recovery");
        const answer = answers.shift();
        if (answer instanceof Error) throw answer;
        return { value: answer, usage };
      }
      if ("tags" in fields) { calls.push("tags"); return { value: { tags: ["navigation"] }, usage }; }
      if ("images" in fields) { calls.push("images"); return { value: { images: [] }, usage }; }
      calls.push("filing");
      return { value: { existingCollectionId: null, newCollection: null, confidence: 0, reasoning: "None" }, usage };
    },
  } as unknown as AI;
  const embeddings = { getModelId: () => "test-embedding", embedTextsWithUsage: async (texts: string[]) => ({ value: texts.map(() => Array(1536).fill(0.1)) }) } as unknown as EmbeddingService;
  const service = new BookmarkServiceImpl(repository, { scrape: async () => page } as unknown as WebScrapingService);
  const processor = new BookmarkProcessorServiceImpl(service, new ContentChunkRepositoryImpl(db), new CollectionRepositoryImpl(db), ai, new BookmarkProcessingRepositoryImpl(db), undefined, embeddings);
  await processor.process(row.id, owner, options);

  const read = () => db.selectFrom("bookmarks").selectAll().where("id", "=", row.id).executeTakeFirstOrThrow();
  const saved = await read();
  return { saved, pair: { home_headline: saved.home_headline, home_opener: saved.home_opener }, calls, service, owner, id: row.id };
}

describe("the pair written with the summary", () => {
  it("is stored trimmed, from the same calls the pipeline already made", async () => {
    const { pair, saved, calls } = await run([ok({ headline: ` ${PAIR.headline} `, opener: `${PAIR.opener}\n` })]);
    expect(pair).toEqual({ home_headline: PAIR.headline, home_opener: PAIR.opener });
    expect(saved).toMatchObject({ processing_status: "completed", cosmic_brief_summary: "Agents navigated by grid codes." });
    expect(calls).toEqual(["images", "summary", "tags", "filing"]);
  });

  it("stays out of the search text and every Bookmark", async () => {
    const { saved, service, id, owner } = await run([ok(PAIR)]);
    const bookmark = await service.findByIdAndUser(id, owner);
    for (const text of [saved.search_document, saved.quick_access, JSON.stringify(bookmark)]) {
      expect(text).toMatch(/navigated by grid codes/i);
      expect(text).not.toMatch(/never seen|always been shut/i);
    }
  });

  it.each([
    ["an 81-scalar headline", { ...PAIR, headline: "x".repeat(81) }],
    ["a blank opener", { ...PAIR, opener: "  " }],
  ])("replaces a stored pair with nothing when a scoped retry returns %s", async (_name, lead) => {
    const { pair, saved } = await run([ok(lead)], RETRY, OLD);
    expect(pair).toEqual(EMPTY);
    expect(saved).toMatchObject({ processing_status: "completed", cosmic_brief_summary: "Agents navigated by grid codes." });
  });

  it.each([["a whole run", {}], ["a scoped retry", RETRY]])("replaces a stored pair in %s", async (_name, options) => {
    expect((await run([ok(PAIR)], options, OLD)).pair).toEqual({ home_headline: PAIR.headline, home_opener: PAIR.opener });
  });

  it("is cleared by an unusable source, whatever the model wrote beside it", async () => {
    const { pair, saved } = await run([unusable], {}, OLD);
    expect(pair).toEqual(EMPTY);
    expect(saved).toMatchObject({ processing_status: "failed", processing_failure_code: "paywall", cosmic_brief_summary: "" });
  });

  it("comes from the smaller turn when the full summary could not be read", async () => {
    const { pair, calls } = await run([incomplete(), ok(PAIR)]);
    expect(pair).toEqual({ home_headline: PAIR.headline, home_opener: PAIR.opener });
    expect(calls.filter((call) => call === "summary" || call === "recovery")).toEqual(["summary", "recovery"]);
  });

  it("is left alone, like the brief, when the model call fails", async () => {
    const { pair, saved } = await run([new Error("provider down")], RETRY, { ...OLD, cosmic_brief_summary: "Earlier brief." } as typeof OLD);
    expect(pair).toEqual(OLD);
    expect(saved).toMatchObject({ processing_status: "failed", cosmic_brief_summary: "Earlier brief." });
  });

  it("is cleared with the linked article's brief when the linked page turns out unreadable", async () => {
    const { pair, saved } = await run([unusable, new Error("provider down")], {}, OLD, true);
    expect(pair).toEqual(EMPTY);
    expect(saved.cosmic_brief_summary).toBe("");
  });
});

it("leaves no pair text or hero URL in logs or the processing timeline", async () => {
  const written: unknown[] = [];
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => jest.spyOn(console, level).mockImplementation((...args) => { written.push(args); }));
  try {
    for (const answers of [[ok(PAIR)], [ok({ ...PAIR, opener: `${PAIR.opener} ${"x".repeat(160)}` })], [incomplete(), ok(PAIR)], [incomplete(), incomplete()], [unusable]]) {
      const { id } = await run(answers);
      const runs = await db.selectFrom("bookmark_processing_runs").selectAll().where("bookmark_id", "=", id).execute();
      expect(runs).toHaveLength(1);
      written.push(runs, await db.selectFrom("bookmark_processing_events").selectAll().where("run_id", "=", runs[0].id).execute());
      written.push((await db.selectFrom("bookmarks").select("processing_error").where("id", "=", id).executeTakeFirstOrThrow()).processing_error);
    }
  } finally {
    spies.forEach((spy) => spy.mockRestore());
  }
  const text = JSON.stringify(written);
  expect(text).toContain("Generate summary");
  expect(text).not.toMatch(/never seen|always been shut|spy-hero/);
});
