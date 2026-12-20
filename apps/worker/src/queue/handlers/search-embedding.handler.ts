import { Inject, Injectable, Logger } from "@nestjs/common";
import { isSearchUuid, SearchEmbeddingService } from "@cosmic-dolphin/shared";
import { SEARCH_EMBEDDING_SERVICE } from "../tokens";
import type {
  MessageHandler,
  MessageContext,
} from "../interfaces/message-handler.interface";
import type { QueueMessage } from "../../types/queue.types";

/**
 * Buys the missing search vectors of one save. Nothing sends this message
 * automatically: an operator queues it, because every message can cost money.
 */
@Injectable()
export class SearchEmbeddingHandler implements MessageHandler {
  private readonly logger = new Logger(SearchEmbeddingHandler.name);
  constructor(
    @Inject(SEARCH_EMBEDDING_SERVICE)
    private readonly service: SearchEmbeddingService,
  ) {}
  canHandle(type: string) {
    return type === "search_embed_missing";
  }
  getMessageType() {
    return "search_embed_missing";
  }
  async handle(message: QueueMessage, context?: MessageContext): Promise<void> {
    const started = Date.now();
    const data = message.message?.data;
    if (!isSearchUuid(data?.bookmarkId) || !isSearchUuid(data?.userId))
      throw Object.assign(new Error("Invalid Search embedding message"), {
        shouldRetry: false,
      });
    const result = await this.service.embedMissing(
      data.bookmarkId,
      data.userId,
      context?.signal,
    );
    this.logger.log({
      event: "search_embedding_backfilled",
      requestId: String(message.msg_id),
      ...result,
      elapsedMs: Date.now() - started,
    });
  }
}
