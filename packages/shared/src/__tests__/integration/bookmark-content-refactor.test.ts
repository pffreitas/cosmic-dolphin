import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { BookmarkRepositoryImpl } from "../../repositories/bookmark.repository";
import { BookmarkServiceImpl } from "../../services/bookmark.service";
import { BookmarkProcessorServiceImpl } from "../../services/bookmark.processor.service";
import { getTestDatabase } from "../../test-utils/database";
import { TestDataFactory } from "../../test-utils/factories";
import { WebScrapingService } from "../../services/web-scraping.service";
import { AI } from "../../ai";
import { ContentChunkRepository } from "../../repositories/content-chunk.repository";
import { CollectionRepositoryImpl } from "../../repositories/collection.repository";
import { BookmarkProcessingRepositoryImpl } from "../../repositories/bookmark-processing.repository";
import { ChunkingService } from "../../services/chunking.service";
import { EmbeddingService } from "../../services/embedding.service";

describe("Bookmark Content Refactor Integration", () => {
  let repository: BookmarkRepositoryImpl;
  let collectionRepository: CollectionRepositoryImpl;
  let service: BookmarkServiceImpl;
  let processorService: BookmarkProcessorServiceImpl;
  let mockWebScrapingService: jest.Mocked<WebScrapingService>;
  let mockContentChunkRepository: jest.Mocked<ContentChunkRepository>;
  let mockAI: jest.Mocked<AI>;
  let mockChunkingService: jest.Mocked<ChunkingService>;
  let mockEmbeddingService: jest.Mocked<EmbeddingService>;
  let testUserId: string;

  beforeEach(() => {
    const db = getTestDatabase();

    repository = new BookmarkRepositoryImpl(db);
    collectionRepository = new CollectionRepositoryImpl(db);

    mockWebScrapingService = {
      scrape: jest.fn(),
      isValidUrl: jest.fn(),
      scrapeContent: jest.fn(),
      extractMetadataFromUrl: jest.fn(),
    } as jest.Mocked<WebScrapingService>;

    mockContentChunkRepository = {
      stageTextGeneration:jest.fn(async () => ({ generation:"fixture-generation",sourceVersion:"fixture-source",chunkIds:[] })),
      publishTextGeneration:jest.fn(async () => true),
      createTextChunk: jest.fn(),
      updateTextChunkEmbedding: jest.fn(),
      findByScrapedContentId: jest.fn(),
      findTextChunksByScrapedContentId: jest.fn(),
      findImageChunksByScrapedContentId: jest.fn(),
      findById: jest.fn(),
      deleteByScrapedContentId: jest.fn(),
      delete: jest.fn(),
    } as jest.Mocked<ContentChunkRepository>;

    const generateObjectValue = async (input: any) => {
      const fields = input.schema.shape
        ? Object.keys(input.schema.shape).sort().join(",")
        : Object.keys(input.schema.jsonSchema.properties).sort().join(",");
      if (fields === "brief,contentStatus,headline,keyPoints,opener,overview,sections,title,unusableReason") {
        return {
          contentStatus: "ok",
          unusableReason: null,
          title: "Generated title",
          brief: "Generated brief summary",
          overview: "Generated AI summary",
          keyPoints: ["First finding", "Second finding"],
          sections: [],
        };
      }
      if (fields === "images") {
        return {
          images: [
            { url: "https://example.com/image.jpg", title: "Test image", description: "A test image" },
          ],
        };
      }
      if (fields === "tags") return { tags: ["ai", "processing"] };
      if (fields === "confidence,existingCollectionId,newCollection,reasoning") {
        return {
          existingCollectionId: null,
          newCollection: null,
          confidence: 0.4,
          reasoning: "No matching collection",
        };
      }
      throw new Error(`Unexpected schema: ${fields}`);
    };

    mockAI = {
      newSession: jest.fn(),
      newTask: jest.fn(),
      newSubTask: jest.fn(),
      generateText: jest.fn<any>().mockResolvedValue({
        value: "Generated AI summary",
        text: "Generated AI summary",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      }),
      generateObjectWithUsage: jest.fn().mockImplementation(async (input: any) => ({
        value: await generateObjectValue(input),
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      })),
      generateObject: jest.fn().mockImplementation(generateObjectValue),
      prompt: jest.fn(),
      processStream: jest.fn(),
    } as any;

    mockChunkingService = {
      chunkHtml: jest.fn<any>().mockReturnValue([]),
      stripHtml: jest.fn<any>().mockReturnValue(""),
    };

    mockEmbeddingService = {
      embedText: jest.fn<any>().mockResolvedValue([0.1, 0.2, 0.3]),
      embedTexts: jest.fn<any>().mockResolvedValue([[0.1, 0.2, 0.3]]),
      embedTextWithUsage: jest.fn<any>().mockResolvedValue({
        value: [0.1, 0.2, 0.3],
        usage: { inputTokens: 1, totalTokens: 1 },
      }),
      embedTextsWithUsage: jest.fn<any>().mockResolvedValue({
        value: [[0.1, 0.2, 0.3]],
        usage: { inputTokens: 1, totalTokens: 1 },
      }),
      getModelId: jest.fn<any>().mockReturnValue("openai/text-embedding-3-small"),
    };

    service = new BookmarkServiceImpl(repository, mockWebScrapingService);
    processorService = new BookmarkProcessorServiceImpl(
      service,
      mockContentChunkRepository,
      collectionRepository,
      mockAI,
      new BookmarkProcessingRepositoryImpl(db),
      mockChunkingService,
      mockEmbeddingService
    );
    testUserId = TestDataFactory.generateUserId();
  });

  describe("first fetch and the title", () => {
    const scraped = {
      title: "Scraped title",
      content: "Body text of the page.",
      metadata: { wordCount: 4 },
    };

    it("keeps the title the owner set while the first fetch was in flight", async () => {
      const row = await repository.create(TestDataFactory.createBookmark({
        user_id: testUserId, source_url: "https://example.com/slow", title: "example.com",
      }));
      const bookmark = (await service.findByIdAndUser(row.id, testUserId))!;
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      mockWebScrapingService.scrape.mockImplementationOnce(async () => {
        await held;
        return scraped;
      });

      const fetching = service.ensureScrapedContent(bookmark);
      await repository.update(row.id, { title: "My own title", quick_access: "My own title" });
      release();
      await fetching;

      const after = (await service.findByIdAndUser(row.id, testUserId))!;
      expect(after.title).toBe("My own title");
      expect(after.quickAccess).toBe("My own title https://example.com/slow");
      expect(after.metadata?.wordCount).toBe(4);
      expect(bookmark.title).toBe("example.com");
    });

    it("keeps the owner's title in memory unchanged when the guarded write is refused", async () => {
      const row = await repository.create(TestDataFactory.createBookmark({
        user_id: testUserId, source_url: "https://example.com/slow2", title: "example.com",
      }));
      const bookmark = (await service.findByIdAndUser(row.id, testUserId))!;
      await repository.update(row.id, { title: "Retitled before the write" });
      mockWebScrapingService.scrape.mockResolvedValueOnce(scraped);

      await service.ensureScrapedContent(bookmark);

      expect(bookmark.title).toBe("example.com");
      expect((await service.findByIdAndUser(row.id, testUserId))!.title).toBe("Retitled before the write");
    });

    it("still replaces the provisional title when nobody retitled", async () => {
      const row = await repository.create(TestDataFactory.createBookmark({
        user_id: testUserId, source_url: "https://example.com/quiet", title: "example.com",
      }));
      const bookmark = (await service.findByIdAndUser(row.id, testUserId))!;
      mockWebScrapingService.scrape.mockResolvedValueOnce(scraped);

      await service.ensureScrapedContent(bookmark);

      const after = (await service.findByIdAndUser(row.id, testUserId))!;
      expect(after.title).toBe("Scraped title");
      expect(after.quickAccess).toBe("Scraped title https://example.com/quiet");
      expect(bookmark.title).toBe("Scraped title");
    });
  });

  describe("failExhausted", () => {
    const seed = async (runStatus: "running" | "completed") => {
      const db = getTestDatabase();
      const row = await repository.create(TestDataFactory.createBookmark({
        user_id: testUserId, source_url: `https://example.com/exhausted-${runStatus}`, processing_status: "processing",
      }));
      const processing = new BookmarkProcessingRepositoryImpl(db);
      const run = await processing.createRun({
        bookmarkId: row.id, userId: testUserId, status: runStatus, startedAt: new Date(Date.now() - 5000),
      });
      await processing.updateRun(run.id, { inputTokens: 11, totalTokens: 15 });
      const status = runStatus;
      await processing.createEvent({ runId: run.id, kind: "run", name: "Processing run", status, sequence: 1, startedAt: new Date(Date.now() - 5000) });
      const phase = await processing.createEvent({ runId: run.id, kind: "phase", phase: "summarise", name: "Summarise", status, sequence: 2, startedAt: new Date(Date.now() - 4000) });
      await processing.createEvent({ runId: run.id, parentEventId: phase.id, kind: "turn", phase: "summarise", name: "Turn", status, sequence: 3, startedAt: new Date(Date.now() - 3000) });
      return { row, processing };
    };

    it("fails a stranded run in place and then the bookmark", async () => {
      const { row, processing } = await seed("running");

      await expect(processorService.failExhausted(row.id, testUserId, "Stopped")).resolves.toBe(true);

      const timeline = (await processing.findLatestTimeline(row.id, testUserId))!;
      expect(timeline.run).toMatchObject({ status: "failed", error: "Stopped", inputTokens: 11, totalTokens: 15 });
      expect(timeline.run.endedAt).toBeInstanceOf(Date);
      expect(timeline.events.map((event) => event.status)).toEqual(["failed", "failed", "failed"]);
      expect(timeline.events.map((event) => event.error)).toEqual([
        "Stopped", "Interrupted before it finished", "Interrupted before it finished",
      ]);
      expect(timeline.events.every((event) => event.endedAt instanceof Date)).toBe(true);
      expect((await service.findByIdAndUser(row.id, testUserId))!.processingStatus).toBe("failed");
    });

    it("rolls everything back when archiving fails, so a Retry cannot queue a second message", async () => {
      const { row, processing } = await seed("running");

      await expect(
        processorService.failExhausted(row.id, testUserId, "Stopped", {
          dispose: async () => {
            throw new Error("pgmq down");
          },
        })
      ).rejects.toThrow("pgmq down");

      expect((await service.findByIdAndUser(row.id, testUserId))!.processingStatus).toBe("processing");
      expect((await processing.findLatestTimeline(row.id, testUserId))!.run.status).toBe("running");
      // The message is still the one live message: a Retry is refused.
      expect(await repository.startReprocess(row.id, testUserId)).toMatchObject({ queued: false });
    });

    it("commits the closure, the status and the disposal together", async () => {
      const { row, processing } = await seed("running");
      let disposed = 0;

      await processorService.failExhausted(row.id, testUserId, "Stopped", {
        dispose: async () => {
          disposed++;
        },
      });

      expect(disposed).toBe(1);
      expect((await service.findByIdAndUser(row.id, testUserId))!.processingStatus).toBe("failed");
      expect((await processing.findLatestTimeline(row.id, testUserId))!.run.status).toBe("failed");
    });

    it("leaves a completed run alone and still fails the processing bookmark", async () => {
      const { row, processing } = await seed("completed");
      const before = (await processing.findLatestTimeline(row.id, testUserId))!;

      await processorService.failExhausted(row.id, testUserId, "Stopped");

      expect(await processing.findLatestTimeline(row.id, testUserId)).toEqual(before);
      expect((await service.findByIdAndUser(row.id, testUserId))!.processingStatus).toBe("failed");
    });
  });

  describe("content separation and retrieval", () => {
    it("recovers a pending video in place across separate processing attempts", async () => {
      const row = await repository.create(TestDataFactory.createBookmark({
        user_id: testUserId, source_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }));
      const bookmark = (await service.findByIdAndUser(row.id, testUserId))!;
      mockWebScrapingService.scrape.mockResolvedValueOnce({
        title: "Saved video", content: "", metadata: {
          openGraph: { site_name: "YouTube" }, wordCount: 0,
          extraction: { status: "pending", provider: "supadata", jobId: "job-1", fetchedAt: new Date().toISOString(), retryable: true },
        },
      });
      await expect(service.ensureScrapedContent(bookmark)).rejects.toMatchObject({ code: "pending", shouldRetry: true });
      const pending = (await repository.getScrapedUrlContent(bookmark.id))!;
      expect(pending.metadata.extraction?.jobId).toBe("job-1");
      expect((await service.findByIdAndUser(row.id, testUserId))?.title).toBe("Saved video");

      mockWebScrapingService.scrape.mockResolvedValueOnce({
        title: "Saved video", content: "Transcript: Actual video content.", metadata: {
          openGraph: { site_name: "YouTube" }, wordCount: 4,
          extraction: { status: "complete", provider: "supadata", fetchedAt: new Date().toISOString() },
        },
      });
      // A new service instance models a restarted worker, without any local cache.
      const restarted = new BookmarkServiceImpl(repository, mockWebScrapingService);
      const recovered = await restarted.ensureScrapedContent(bookmark);
      expect(mockWebScrapingService.scrape).toHaveBeenLastCalledWith(bookmark.sourceUrl, { transcriptJobId: "job-1" });
      expect(recovered?.id).toBe(pending.id);
      expect(recovered?.metadata.extraction?.status).toBe("complete");
      expect(recovered?.content).toContain("Actual video content");
      const rows = await getTestDatabase().selectFrom("scraped_url_contents").select("id").where("bookmark_id", "=", bookmark.id).execute();
      expect(rows).toHaveLength(1);
    });

    it("should properly separate bookmark metadata from scraped content", async () => {
      // Create a bookmark without content field
      const bookmarkData = TestDataFactory.createBookmark({
        user_id: testUserId,
        source_url: "https://example.com/article",
        title: "Test Article",
      });

      const bookmark = await repository.create(bookmarkData);

      // Verify bookmark doesn't have content field
      expect(bookmark).not.toHaveProperty("content");

      // Add scraped content separately
      const scrapedContent = TestDataFactory.createScrapedUrlContent({
        bookmark_id: bookmark.id,
        title: "Scraped Article Title",
        content:
          "This is the actual scraped content that should be used for AI processing.",
      });

      await repository.insertScrapedUrlContents(bookmark.id, {
        title: scrapedContent.title,
        content: scrapedContent.content,
        metadata: scrapedContent.metadata,
        images: scrapedContent.images,
        links: scrapedContent.links,
      });

      // Retrieve and verify separation
      const retrievedBookmark = await service.findByIdAndUser(
        bookmark.id,
        testUserId
      );
      const retrievedContent = await service.getScrapedUrlContent(bookmark.id);

      expect(retrievedBookmark).toBeDefined();
      expect(retrievedBookmark!.id).toBe(bookmark.id);
      expect(retrievedBookmark).not.toHaveProperty("content");

      expect(retrievedContent).toBeDefined();
      expect(retrievedContent!.bookmarkId).toBe(bookmark.id);
      expect(retrievedContent!.content).toBe(scrapedContent.content);
      expect(retrievedContent!.title).toBe(scrapedContent.title);
    });

    it("should handle bookmark processing workflow with separated content", async () => {
      // Create bookmark and scraped content
      const bookmarkData = TestDataFactory.createBookmark({
        user_id: testUserId,
        source_url: "https://example.com/processing-test",
      });

      const bookmark = await repository.create(bookmarkData);

      const scrapedContent = TestDataFactory.createScrapedUrlContent({
        bookmark_id: bookmark.id,
        content: "Content for AI processing and analysis.",
      });

      await repository.insertScrapedUrlContents(bookmark.id, {
        title: scrapedContent.title,
        content: scrapedContent.content,
        metadata: scrapedContent.metadata,
        images: scrapedContent.images,
        links: scrapedContent.links,
      });

      // Mock AI services
      const mockSession = {
        sessionID: "test-session",
        refID: bookmark.id,
      };

      mockAI.newSession.mockResolvedValue(mockSession);

      mockAI.newTask.mockResolvedValue({
        taskID: "summary-task",
        sessionID: mockSession.sessionID,
        name: "summarize",
        status: "pending",
        subTasks: {},
      });

      mockAI.newSubTask.mockResolvedValue({
        taskID: "subtask-id",
        name: "test-subtask",
        status: "pending",
      });

      // Process the bookmark
      await processorService.process(bookmark.id, testUserId);

      // Verify the bookmark was updated with AI-generated content
      const updatedBookmark = await service.findByIdAndUser(
        bookmark.id,
        testUserId
      );
      expect(updatedBookmark!.cosmicSummary).toContain("Generated AI summary");
      expect(updatedBookmark!.cosmicSummary).toContain("## Key Points");
      expect(updatedBookmark!.cosmicBriefSummary).toBe("Generated brief summary");
      expect(updatedBookmark!.cosmicKeyPoints).toEqual(["First finding", "Second finding"]);
      expect(updatedBookmark!.cosmicTags).toEqual(["ai", "processing"]);

      // Verify original scraped content remains unchanged
      const unchangedContent = await service.getScrapedUrlContent(bookmark.id);
      expect(unchangedContent!.content).toBe(scrapedContent.content);
    });

    it("should maintain data integrity across bookmark and scraped content operations", async () => {
      // Create multiple bookmarks with their respective scraped content
      const bookmarks = [];
      const scrapedContents = [];

      for (let i = 0; i < 3; i++) {
        const bookmarkData = TestDataFactory.createBookmark({
          user_id: testUserId,
          source_url: `https://example.com/article-${i}`,
          title: `Article ${i}`,
        });

        const bookmark = await repository.create(bookmarkData);
        bookmarks.push(bookmark);

        const scrapedContent = TestDataFactory.createScrapedUrlContent({
          bookmark_id: bookmark.id,
          title: `Scraped Title ${i}`,
          content: `Scraped content for article ${i}`,
        });

        await repository.insertScrapedUrlContents(bookmark.id, {
          title: scrapedContent.title,
          content: scrapedContent.content,
          metadata: scrapedContent.metadata,
          images: scrapedContent.images,
          links: scrapedContent.links,
        });

        scrapedContents.push(scrapedContent);
      }

      // Verify all data is correctly stored and retrievable
      for (let i = 0; i < 3; i++) {
        const retrievedBookmark = await service.findByIdAndUser(
          bookmarks[i].id,
          testUserId
        );
        const retrievedContent = await service.getScrapedUrlContent(
          bookmarks[i].id
        );

        expect(retrievedBookmark).toBeDefined();
        expect(retrievedBookmark!.title).toBe(`Article ${i}`);
        expect(retrievedBookmark).not.toHaveProperty("content");

        expect(retrievedContent).toBeDefined();
        expect(retrievedContent!.title).toBe(`Scraped Title ${i}`);
        expect(retrievedContent!.content).toBe(
          `Scraped content for article ${i}`
        );
        expect(retrievedContent!.bookmarkId).toBe(bookmarks[i].id);
      }

      // Verify cross-contamination doesn't occur
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          if (i !== j) {
            const content = await service.getScrapedUrlContent(bookmarks[i].id);
            expect(content!.content).not.toBe(
              `Scraped content for article ${j}`
            );
          }
        }
      }
    });

    it("should fetch and persist missing scraped content", async () => {
      const bookmarkData = TestDataFactory.createBookmark({
        user_id: testUserId,
      });

      const bookmark = await repository.create(bookmarkData);

      // Don't create scraped content
      const content = await service.getScrapedUrlContent(bookmark.id);
      expect(content).toBeNull();

      const scrapedContent = TestDataFactory.createScrapedUrlContent({
        bookmark_id: bookmark.id,
        title: "Fetched title",
        content: "Fetched content",
      });
      mockWebScrapingService.scrape.mockResolvedValue({
        title: scrapedContent.title,
        content: scrapedContent.content,
        metadata: scrapedContent.metadata,
        images: scrapedContent.images,
        links: scrapedContent.links,
      });

      const domainBookmark = await service.findByIdAndUser(
        bookmark.id,
        testUserId
      );
      const fetched = await service.ensureScrapedContent(domainBookmark!);

      expect(mockWebScrapingService.scrape).toHaveBeenCalledWith(
        domainBookmark!.sourceUrl
      );
      expect(fetched).toEqual(
        expect.objectContaining({
          bookmarkId: bookmark.id,
          title: "Fetched title",
          content: "Fetched content",
        })
      );
    });

    it("run keeps owner edits made while processing", async () => {
      const bookmark = await repository.create(
        TestDataFactory.createBookmark({
          user_id: testUserId,
          source_url: "https://example.com/edited-while-processing",
          title: "Original title",
          is_archived: false,
          is_favorite: false,
        })
      );
      const scraped = TestDataFactory.createScrapedUrlContent({
        bookmark_id: bookmark.id,
        content: "Content that takes a while to summarise.",
      });
      await repository.insertScrapedUrlContents(bookmark.id, {
        title: scraped.title,
        content: scraped.content,
        metadata: scraped.metadata,
        images: scraped.images,
        links: scraped.links,
      });
      mockAI.newSession.mockResolvedValue({ sessionID: "s", refID: bookmark.id });

      // The owner acts during the model call, after the run read the row and
      // before it writes its result.
      const original = mockAI.generateObjectWithUsage.getMockImplementation()!;
      let edited = false;
      mockAI.generateObjectWithUsage.mockImplementation(async (input: any) => {
        if (!edited) {
          edited = true;
          await service.update(bookmark.id, {
            isArchived: true,
            isFavorite: true,
            title: "Owner retitled",
            cosmicBriefSummary:"Owner revised brief",
          });
        }
        return original(input);
      });

      await processorService.process(bookmark.id, testUserId);

      const after = await service.findByIdAndUser(bookmark.id, testUserId);
      expect(edited).toBe(true);
      expect(after!.isArchived).toBe(true);
      expect(after!.isFavorite).toBe(true);
      expect(after!.title).toBe("Owner retitled");
      expect(after!.cosmicBriefSummary).toBe("Owner revised brief");
    });

    it("should support updating bookmark metadata without affecting scraped content", async () => {
      const bookmarkData = TestDataFactory.createBookmark({
        user_id: testUserId,
        is_favorite: false,
      });

      const bookmark = await repository.create(bookmarkData);

      const scrapedContent = TestDataFactory.createScrapedUrlContent({
        bookmark_id: bookmark.id,
      });

      await repository.insertScrapedUrlContents(bookmark.id, {
        title: scrapedContent.title,
        content: scrapedContent.content,
        metadata: scrapedContent.metadata,
        images: scrapedContent.images,
        links: scrapedContent.links,
      });

      // Update bookmark metadata
      const updatedBookmark = await service.update(bookmark.id, {
        isFavorite: true,
        cosmicSummary: "User-added summary",
      });

      expect(updatedBookmark.isFavorite).toBe(true);
      expect(updatedBookmark.cosmicSummary).toBe("User-added summary");

      // Verify scraped content remains unchanged
      const unchangedContent = await service.getScrapedUrlContent(bookmark.id);
      expect(unchangedContent!.content).toBe(scrapedContent.content);
      expect(unchangedContent!.title).toBe(scrapedContent.title);
    });
  });
});
