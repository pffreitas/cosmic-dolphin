import { afterEach, expect, it, spyOn } from "bun:test";
import type {
  LanguageModelV2,
  LanguageModelV2StreamPart,
} from "@ai-sdk/provider";
import {
  AI,
  SearchServiceImpl,
  type BookmarkRepository,
  type CollectionRepository,
  type EmbeddingService,
} from "@cosmic-dolphin/shared";

const privateQuery = "private query sentinel",
  privateUrl = "https://private-source.invalid/secret",
  privateNote = "private note sentinel";
const failure = () => new Error(`${privateQuery} ${privateUrl} ${privateNote}`);
const row = {
  id: "save",
  user_id: "owner-private-id",
  source_url: privateUrl,
  title: "Private title",
  cosmic_brief_summary: privateNote,
  cosmic_tags: [],
  metadata: {},
  collection_id: "collection",
  is_archived: false,
  is_private_link: false,
  is_public: false,
  read_at: null,
  processing_status: "completed",
  created_at: new Date(),
  updated_at: new Date(),
};
const embeddings: EmbeddingService = {
  getModelId: () => "fixture",
  embedText: async () => [1],
  embedTexts: async () => [[1]],
  embedTextWithUsage: async () => ({ value: [1] }),
  embedTextsWithUsage: async () => ({ value: [[1]] }),
};
let restore: () => void = () => {};
afterEach(() => restore());
function logs() {
  const spy = spyOn(console, "error").mockImplementation(() => {});
  restore = () => spy.mockRestore();
  return spy;
}
function assertPrivateFree(calls: unknown) {
  const text = JSON.stringify(calls);
  for (const value of [
    privateQuery,
    privateUrl,
    privateNote,
    "owner-private-id",
    "Private title",
  ])
    expect(text).not.toContain(value);
}
it("logs safe metadata for retained legacy retrieval/enrichment failures without changing returned rows", async () => {
  const spy = logs();
  const repository = {
    fullTextSearch: async () => {
      throw failure();
    },
    vectorSearch: async () => [
      { bookmark: row, score: 1, matchedChunk: privateNote },
    ],
  } as unknown as BookmarkRepository;
  const collections = {
    getCollectionsByIds: async () => {
      throw failure();
    },
  } as unknown as CollectionRepository;
  const service = new SearchServiceImpl(
    repository,
    embeddings,
    {} as AI,
    collections,
  );
  const result = await service.hybridSearch("owner-private-id", privateQuery);
  expect(result.map((item) => item.bookmark.id)).toEqual(["save"]);
  expect(result[0].matchedChunks).toEqual([privateNote]);
  expect(spy.mock.calls).toHaveLength(2);
  assertPrivateFree(spy.mock.calls);
  const failedEmbedding = {
    ...embeddings,
    embedText: async () => {
      throw failure();
    },
  };
  expect(
    await new SearchServiceImpl(
      repository,
      failedEmbedding,
      {} as AI,
    ).hybridSearch("owner-private-id", privateQuery),
  ).toEqual([]);
  expect(
    spy.mock.calls.map((call) => (call[1] as { code: string }).code),
  ).toContain("ENRICHMENT_FAILED");
  assertPrivateFree(spy.mock.calls);
});
it("suppresses AI SDK raw provider-error logging for retained legacy Ask and retains results→sources ordering", async () => {
  const spy = logs(),
    order: string[] = [];
  let calls = 0;
  const model: LanguageModelV2 = {
    specificationVersion: "v2",
    provider: "privacy-fixture",
    modelId: "privacy-fixture",
    supportedUrls: {},
    doGenerate: async () => {
      throw failure();
    },
    doStream: async (options) => {
      calls++;
      expect(JSON.stringify(options.prompt)).toContain(privateQuery);
      expect(JSON.stringify(options.prompt)).toContain(privateUrl);
      return {
        stream: new ReadableStream<LanguageModelV2StreamPart>({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({ type: "error", error: failure() });
            controller.close();
          },
        }),
      };
    },
  };
  class Provider extends AI {
    getModel() {
      return model;
    }
  }
  const repository = {
    fullTextSearch: async () => [
      { bookmark: { ...row, collection_id: null }, score: 1 },
    ],
    vectorSearch: async () => [],
  } as unknown as BookmarkRepository;
  const service = new SearchServiceImpl(repository, embeddings, new Provider());
  await service
    .askWithContext("owner-private-id", privateQuery, {
      onResults: () => order.push("results"),
      onSources: (sources) => {
        expect(sources[0].bookmarkId).toBe("save");
        order.push("sources");
      },
      onChunk: () => order.push("chunk"),
    })
    .catch(() => undefined);
  expect(calls).toBe(1);
  expect(order).toEqual(["results", "sources"]);
  expect(spy.mock.calls).toHaveLength(1);
  expect(spy.mock.calls[0][1]).toEqual({
    version: 1,
    code: "MODEL_STREAM_FAILED",
  });
  assertPrivateFree(spy.mock.calls);
});
