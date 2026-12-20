import { Kysely, sql } from "kysely";
import type { Database } from "../database/schema";
import type { ContentChunkRepository } from "../repositories/content-chunk.repository";
import {
  markCurrentSearchWriter,
  rebuildSearchProjection,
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
  /** Set when reprocessing left the save with more than one stored text. */
  storedTexts?: number;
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
    const rows = await this.db
      .selectFrom("bookmarks as b")
      .leftJoin("scraped_url_contents as s", "s.bookmark_id", "b.id")
      .select([
        "b.processing_status",
        "s.id",
        sql<boolean>`exists(select 1 from content_chunks c join text_chunks t on t.chunk_id=c.id
          where c.scraped_content_id=s.id and c.source_version=s.search_source_version
          and c.generation=s.active_chunk_generation and t.embedding_model=${model}
          and t.embedding is not null)`.as("current"),
      ])
      .where("b.id", "=", bookmarkId)
      .where("b.user_id", "=", ownerId)
      .orderBy("s.id")
      .execute();
    if (!rows.length) return { outcome: "missing", chunks: 0 };
    if (rows.every((row) => row.current)) return { outcome: "current", chunks: 0 };
    if (rows[0].processing_status === "processing")
      return { outcome: "processing", chunks: 0 };

    const result: SearchEmbeddingResult = { outcome: "no_text", chunks: 0 };
    if (rows.length > 1) result.storedTexts = rows.length;
    for (const { id, current } of rows) {
      if (!id || current) continue;
      const bought = await this.embedText(id, bookmarkId, ownerId, model, signal);
      if (!bought) continue;
      result.outcome = "embedded";
      result.chunks += bought.chunks;
      result.tokens = (result.tokens ?? 0) + bought.tokens;
    }
    return result;
  }

  private async embedText(
    sourceId: string,
    bookmarkId: string,
    ownerId: string,
    model: string,
    signal?: AbortSignal,
  ): Promise<{ chunks: number; tokens: number } | null> {
    const source = await this.prepare(sourceId, bookmarkId, ownerId);
    const pieces = this.chunkingService.chunkHtml(source.content);
    if (!pieces.length) return null;
    const staged = await this.chunkRepository.stageTextGeneration(
      sourceId,
      source.text,
      pieces,
      source.version,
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
        sourceId,
        staged.sourceVersion,
        staged.generation,
        model,
        pieces.length,
        ownerId,
      );
      if (!published)
        throw new SearchWriterSourceConflict("the vectors were refused");
      return {
        chunks: pieces.length,
        tokens: embeddings.usage?.totalTokens ?? 0,
      };
    } catch (error) {
      await this.discard(sourceId, staged.generation).catch(() => {});
      throw error;
    }
  }

  /**
   * Stores the readable text the vectors must match. The search projection
   * cleans one stored text per save, but reprocessing used to add a second.
   */
  private async prepare(
    sourceId: string,
    bookmarkId: string,
    ownerId: string,
  ): Promise<{ content: string; text: string; version: string }> {
    return this.db.transaction().execute(async (trx) => {
      await markCurrentSearchWriter(trx);
      const owned = await trx
        .selectFrom("bookmarks")
        .select("search_document_version")
        .where("id", "=", bookmarkId)
        .where("user_id", "=", ownerId)
        .forUpdate()
        .executeTakeFirst();
      const source = await trx
        .selectFrom("scraped_url_contents")
        .select(["content", "search_text", "search_source_version"])
        .where("id", "=", sourceId)
        .where("bookmark_id", "=", bookmarkId)
        .forUpdate()
        .executeTakeFirst();
      if (!owned || !source)
        throw new SearchWriterSourceConflict("stored text is gone");
      const text = this.chunkingService.stripHtml(source.content);
      let version = source.search_source_version;
      if (source.search_text !== text)
        version = (
          await trx
            .updateTable("scraped_url_contents")
            .set({ search_text: text })
            .where("id", "=", sourceId)
            .returning("search_source_version")
            .executeTakeFirstOrThrow()
        ).search_source_version;
      if (source.search_text !== text || owned.search_document_version === 0)
        await rebuildSearchProjection(trx, bookmarkId);
      return { content: source.content, text, version };
    });
  }

  /** A retry stages its own generation, so a failed one must not linger. */
  private async discard(sourceId: string, generation: string): Promise<void> {
    await sql`delete from content_chunks c where c.scraped_content_id=${sourceId} and c.generation=${generation}
      and not exists(select 1 from scraped_url_contents s where s.id=${sourceId} and s.active_chunk_generation=${generation})`.execute(
      this.db,
    );
  }
}
