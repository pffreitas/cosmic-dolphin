import { Kysely, sql } from "kysely";
import type { Database } from "../database/schema";
import type { ContentChunkRepository } from "../repositories/content-chunk.repository";
import {
  captureSearchWriterFence,
  SearchWriterSourceConflict,
} from "../repositories/search-projection";
import { ChunkingService, ChunkingServiceImpl } from "./chunking.service";
import type { EmbeddingService } from "./embedding.service";

export interface SearchEmbeddingResult {
  /**
   * `embedded`: new vectors are published. Otherwise nothing was bought:
   * `current` already has them, `no_text` has nothing to embed, `processing` is
   * left to the save pipeline, and `missing` no longer exists for that user.
   */
  outcome: "embedded" | "current" | "no_text" | "processing" | "missing";
  chunks: number;
  tokens?: number;
}

/**
 * Creates the search vectors of one save from its stored text, and nothing
 * else: no fetch, no summary, no processing run, and no change to the save's
 * status. Safe to repeat, because a save with current vectors costs nothing.
 */
export class SearchEmbeddingService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly chunkRepository: ContentChunkRepository,
    private readonly embeddingService: EmbeddingService,
    private readonly chunkingService: ChunkingService = new ChunkingServiceImpl(),
  ) {}

  async embedMissing(
    bookmarkId: string,
    ownerId: string,
    signal?: AbortSignal,
  ): Promise<SearchEmbeddingResult> {
    const model = this.embeddingService.getModelId();
    const source = await this.db
      .selectFrom("bookmarks as b")
      .leftJoin("scraped_url_contents as s", "s.bookmark_id", "b.id")
      .select([
        "b.source_url",
        "b.processing_status",
        "s.id",
        "s.content",
        sql<boolean>`exists(select 1 from content_chunks c join text_chunks t on t.chunk_id=c.id
          where c.scraped_content_id=s.id and c.source_version=s.search_source_version
          and c.generation=s.active_chunk_generation and t.embedding_model=${model}
          and t.embedding is not null)`.as("current"),
      ])
      .where("b.id", "=", bookmarkId)
      .where("b.user_id", "=", ownerId)
      .executeTakeFirst();
    if (!source) return { outcome: "missing", chunks: 0 };
    if (source.current) return { outcome: "current", chunks: 0 };
    if (source.processing_status === "processing")
      return { outcome: "processing", chunks: 0 };

    const pieces = this.chunkingService.chunkHtml(source.content ?? "");
    if (!source.id || pieces.length === 0)
      return { outcome: "no_text", chunks: 0 };

    const fence = await captureSearchWriterFence(
      this.db,
      bookmarkId,
      ownerId,
      source.source_url,
    );
    if (!fence.sourceVersion) throw new SearchWriterSourceConflict();
    const staged = await this.chunkRepository.stageTextGeneration(
      source.id,
      this.chunkingService.stripHtml(source.content ?? ""),
      pieces,
      fence.sourceVersion,
      ownerId,
    );
    try {
      const embeddings = await this.embeddingService.embedTextsWithUsage(
        pieces.map((piece) => piece.content),
        { signal },
      );
      for (const [index, chunkId] of staged.chunkIds.entries())
        await this.chunkRepository.updateTextChunkEmbedding(
          chunkId,
          embeddings.value[index],
          model,
        );
      const published = await this.chunkRepository.publishTextGeneration(
        source.id,
        staged.sourceVersion,
        staged.generation,
        model,
        pieces.length,
        ownerId,
      );
      if (!published) throw new SearchWriterSourceConflict();
      return {
        outcome: "embedded",
        chunks: pieces.length,
        tokens: embeddings.usage?.totalTokens,
      };
    } catch (error) {
      await this.discard(source.id, staged.generation).catch(() => {});
      throw error;
    }
  }

  /** A retry stages its own generation, so a failed one must not linger. */
  private async discard(sourceId: string, generation: string): Promise<void> {
    await sql`delete from content_chunks c where c.scraped_content_id=${sourceId} and c.generation=${generation}
      and not exists(select 1 from scraped_url_contents s where s.id=${sourceId} and s.active_chunk_generation=${generation})`.execute(
      this.db,
    );
  }
}
