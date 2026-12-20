import { Kysely, sql, Transaction } from "kysely";
import { BaseRepository } from "./base.repository";
import { randomUUID } from "node:crypto";
import { SearchWriterSourceConflict } from "./search-projection";
import type { ChunkResult } from "../services/chunking.service";
import {
  Database,
  ContentChunk,
  NewContentChunk,
  ContentChunkUpdate,
  NewTextChunk,
  NewImageChunk,
} from "../database/schema";
import {
  BaseContentChunk,
  TextChunk as TypeScriptTextChunk,
  ImageChunk as TypeScriptImageChunk,
  ContentChunk as TypeScriptContentChunk,
} from "../types";

export interface CreateTextChunkData {
  scrapedContentId: string;
  content: string;
  index: number;
  size: number;
  startPosition: number;
  endPosition: number;
}

export interface ContentChunkRepository {
  stageTextGeneration(sourceId: string, text: string, chunks: ChunkResult[], expectedSourceVersion: string, ownerId: string): Promise<{ generation: string; sourceVersion: string; chunkIds: string[] }>;
  publishTextGeneration(sourceId: string, sourceVersion: string, generation: string, model: string, expectedCount: number, ownerId: string): Promise<boolean>;
  createTextChunk(data: CreateTextChunkData): Promise<TypeScriptTextChunk>;
  updateTextChunkEmbedding(
    chunkId: string,
    embedding: number[],
    model?: string
  ): Promise<void>;
  findByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptContentChunk[]>;
  findTextChunksByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptTextChunk[]>;
  findImageChunksByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptImageChunk[]>;
  findById(id: string): Promise<TypeScriptContentChunk | null>;
  deleteByScrapedContentId(scrapedContentId: string): Promise<void>;
  delete(id: string): Promise<void>;
}

export class ContentChunkRepositoryImpl
  extends BaseRepository
  implements ContentChunkRepository
{
  constructor(db: Kysely<Database>) {
    super(db);
  }

  private async lockSource(trx: Transaction<Database>, sourceId: string, ownerId: string) {
    const pointer=await trx.selectFrom("scraped_url_contents").select("bookmark_id").where("id","=",sourceId).executeTakeFirst();
    if(!pointer) return null;
    const owner=await trx.selectFrom("bookmarks").select("id").where("id","=",pointer.bookmark_id).where("user_id","=",ownerId).forUpdate().executeTakeFirst();
    if(!owner) return null;
    return await trx.selectFrom("scraped_url_contents").selectAll().where("id","=",sourceId).where("bookmark_id","=",pointer.bookmark_id).forUpdate().executeTakeFirst() ?? null;
  }
  async stageTextGeneration(sourceId: string, text: string, chunks: ChunkResult[], expectedSourceVersion: string, ownerId: string) {
    return this.db.transaction().execute(async trx => {
      const source=await this.lockSource(trx,sourceId,ownerId);
      if(!source) throw new SearchWriterSourceConflict("stored text is gone");
      if(source.search_source_version!==expectedSourceVersion) throw new SearchWriterSourceConflict("stored text has a newer version");
      if(source.search_text!==text) throw new SearchWriterSourceConflict("readable text is out of date");
      const points=Array.from(text),generation=randomUUID(),chunkIds:string[]=[];
      for(const chunk of chunks) {
        if(chunk.startPosition<0 || chunk.endPosition>points.length || chunk.endPosition<=chunk.startPosition || points.slice(chunk.startPosition,chunk.endPosition).join("")!==chunk.content) throw new Error("Invalid source chunk offsets");
        const base=await trx.insertInto("content_chunks").values({ scraped_content_id:sourceId,chunk_type:"text",index:chunk.index,size:chunk.size,start_position:chunk.startPosition,end_position:chunk.endPosition,source_version:source.search_source_version,generation }).returning("id").executeTakeFirstOrThrow();
        await trx.insertInto("text_chunks").values({ chunk_id:base.id,content:chunk.content }).execute();chunkIds.push(base.id);
      }
      return { generation,sourceVersion:source.search_source_version,chunkIds };
    });
  }
  async publishTextGeneration(sourceId: string, sourceVersion: string, generation: string, model: string, expectedCount: number, ownerId: string): Promise<boolean> {
    return this.db.transaction().execute(async trx => {
      const source=await this.lockSource(trx,sourceId,ownerId);
      if(!source || source.search_source_version!==sourceVersion) return false;
      const chunks=await trx.selectFrom("content_chunks as c").innerJoin("text_chunks as t","t.chunk_id","c.id").select(["c.index","c.start_position","c.end_position","c.source_version","t.content","t.embedding_model"]).where("c.scraped_content_id","=",sourceId).where("c.generation","=",generation).where("t.embedding","is not",null).where(sql<boolean>`vector_norm(t.embedding)>0`).orderBy("c.index").execute();
      const points=Array.from(source.search_text ?? "");let covered=0;
      if(!Number.isInteger(expectedCount) || expectedCount<1 || chunks.length!==expectedCount) return false;
      for(const [index,chunk] of chunks.entries()) {
        if(chunk.index!==index || chunk.source_version!==sourceVersion || chunk.embedding_model!==model || chunk.start_position<0 || chunk.end_position<=covered || chunk.end_position>points.length || points.slice(chunk.start_position,chunk.end_position).join("")!==chunk.content || points.slice(covered,chunk.start_position).join("").trim()) return false;
        covered=chunk.end_position;
      }
      if(covered!==points.length) return false;
      await trx.updateTable("scraped_url_contents").set({ active_chunk_generation:generation }).where("id","=",sourceId).execute();
      await trx.deleteFrom("content_chunks").where("scraped_content_id","=",sourceId).where("chunk_type","=","text").where("generation","is distinct from",generation).execute();return true;
    });
  }

  async createTextChunk(
    data: CreateTextChunkData
  ): Promise<TypeScriptTextChunk> {
    return this.executeQuery(async () => {
      return await this.db.transaction().execute(async (trx) => {
        // Insert base chunk
        const baseChunk = await trx
          .insertInto("content_chunks")
          .values({
            scraped_content_id: data.scrapedContentId,
            chunk_type: "text",
            index: data.index,
            size: data.size,
            start_position: data.startPosition,
            end_position: data.endPosition,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        // Insert text-specific data
        await trx
          .insertInto("text_chunks")
          .values({
            chunk_id: baseChunk.id,
            content: data.content,
          })
          .execute();

        return {
          id: baseChunk.id,
          createdAt: baseChunk.created_at,
          updatedAt: baseChunk.updated_at,
          scrapedContentId: data.scrapedContentId,
          chunkType: "text" as const,
          index: data.index,
          size: data.size,
          startPosition: data.startPosition,
          endPosition: data.endPosition,
          content: data.content,
        };
      });
    }, "createTextChunk");
  }

  async updateTextChunkEmbedding(
    chunkId: string,
    embedding: number[],
    model?: string
  ): Promise<void> {
    if(embedding.length!==1536 || embedding.some(value => !Number.isFinite(value)) || !embedding.some(value => value!==0)) throw new Error("Invalid Search embedding vector");
    return this.executeQuery(async () => {
      const vectorStr = `[${embedding.join(",")}]`;
      await sql`UPDATE text_chunks SET embedding = ${vectorStr}::vector, embedding_model=${model ?? null} WHERE chunk_id = ${chunkId}`.execute(
        this.db
      );
    }, "updateTextChunkEmbedding");
  }

  async findByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptContentChunk[]> {
    return this.executeQuery(async () => {
      const textChunks =
        await this.findTextChunksByScrapedContentId(scrapedContentId);
      const imageChunks =
        await this.findImageChunksByScrapedContentId(scrapedContentId);

      const allChunks: TypeScriptContentChunk[] = [
        ...textChunks,
        ...imageChunks,
      ];

      // Sort by index to maintain order
      return allChunks.sort((a, b) => a.index - b.index);
    }, "findByScrapedContentId");
  }

  async findTextChunksByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptTextChunk[]> {
    return this.executeQuery(async () => {
      const results = await this.db
        .selectFrom("content_chunks")
        .innerJoin("text_chunks", "content_chunks.id", "text_chunks.chunk_id")
        .selectAll("content_chunks")
        .select("text_chunks.content")
        .where("content_chunks.scraped_content_id", "=", scrapedContentId)
        .where("content_chunks.chunk_type", "=", "text")
        .orderBy("content_chunks.index", "asc")
        .execute();

      return results.map((result) => ({
        id: result.id,
        createdAt: result.created_at,
        updatedAt: result.updated_at,
        scrapedContentId,
        chunkType: "text" as const,
        index: result.index,
        size: result.size,
        startPosition: result.start_position,
        endPosition: result.end_position,
        content: result.content,
      }));
    }, "findTextChunksByScrapedContentId");
  }

  async findImageChunksByScrapedContentId(
    scrapedContentId: string
  ): Promise<TypeScriptImageChunk[]> {
    return this.executeQuery(async () => {
      const results = await this.db
        .selectFrom("content_chunks")
        .innerJoin("image_chunks", "content_chunks.id", "image_chunks.chunk_id")
        .selectAll("content_chunks")
        .select([
          "image_chunks.image_data",
          "image_chunks.mime_type",
          "image_chunks.alt_text",
          "image_chunks.original_url",
        ])
        .where("content_chunks.scraped_content_id", "=", scrapedContentId)
        .where("content_chunks.chunk_type", "=", "image")
        .orderBy("content_chunks.index", "asc")
        .execute();

      return results.map((result) => ({
        id: result.id,
        createdAt: result.created_at,
        updatedAt: result.updated_at,
        scrapedContentId,
        chunkType: "image" as const,
        index: result.index,
        size: result.size,
        startPosition: result.start_position,
        endPosition: result.end_position,
        imageData: result.image_data,
        mimeType: result.mime_type,
        altText: result.alt_text || undefined,
        originalUrl: result.original_url || undefined,
      }));
    }, "findImageChunksByScrapedContentId");
  }

  async findById(id: string): Promise<TypeScriptContentChunk | null> {
    return this.executeQuery(async () => {
      const baseChunk = await this.db
        .selectFrom("content_chunks")
        .selectAll()
        .where("id", "=", id)
        .executeTakeFirst();

      if (!baseChunk) {
        return null;
      }

      if (baseChunk.chunk_type === "text") {
        const textData = await this.db
          .selectFrom("text_chunks")
          .selectAll()
          .where("chunk_id", "=", id)
          .executeTakeFirst();

        if (!textData) {
          throw new Error(`Text chunk data not found for chunk ${id}`);
        }

        return {
          id: baseChunk.id,
          createdAt: baseChunk.created_at,
          updatedAt: baseChunk.updated_at,
          scrapedContentId: baseChunk.scraped_content_id,
          chunkType: "text" as const,
          index: baseChunk.index,
          size: baseChunk.size,
          startPosition: baseChunk.start_position,
          endPosition: baseChunk.end_position,
          content: textData.content,
        };
      } else {
        const imageData = await this.db
          .selectFrom("image_chunks")
          .selectAll()
          .where("chunk_id", "=", id)
          .executeTakeFirst();

        if (!imageData) {
          throw new Error(`Image chunk data not found for chunk ${id}`);
        }

        return {
          id: baseChunk.id,
          createdAt: baseChunk.created_at,
          updatedAt: baseChunk.updated_at,
          scrapedContentId: baseChunk.scraped_content_id,
          chunkType: "image" as const,
          index: baseChunk.index,
          size: baseChunk.size,
          startPosition: baseChunk.start_position,
          endPosition: baseChunk.end_position,
          imageData: imageData.image_data,
          mimeType: imageData.mime_type,
          altText: imageData.alt_text || undefined,
          originalUrl: imageData.original_url || undefined,
        };
      }
    }, "findById");
  }

  async deleteByScrapedContentId(scrapedContentId: string): Promise<void> {
    return this.executeQuery(async () => {
      await this.db
        .deleteFrom("content_chunks")
        .where("scraped_content_id", "=", scrapedContentId)
        .execute();
    }, "deleteByScrapedContentId");
  }

  async delete(id: string): Promise<void> {
    return this.executeQuery(async () => {
      await this.db.deleteFrom("content_chunks").where("id", "=", id).execute();
    }, "delete");
  }
}
