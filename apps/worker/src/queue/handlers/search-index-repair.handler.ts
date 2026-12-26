import { Inject, Injectable, Logger } from "@nestjs/common";
import { Kysely } from "kysely";
import {
  Database,
  isSearchUuid,
  rebuildSearchProjection,
} from "@cosmic-dolphin/shared";
import { DATABASE_INSTANCE } from "../tokens";
import type {
  MessageHandler,
  MessageContext,
} from "../interfaces/message-handler.interface";
import type { QueueMessage } from "../../types/queue.types";

@Injectable()
export class SearchIndexRepairHandler implements MessageHandler {
  readonly ownsTerminalState = true;
  private readonly logger = new Logger(SearchIndexRepairHandler.name);
  constructor(
    @Inject(DATABASE_INSTANCE) private readonly db: Kysely<Database>,
  ) {}
  canHandle(type: string) {
    return type === "search_index_repair";
  }
  getMessageType() {
    return "search_index_repair";
  }
  async handle(message: QueueMessage, context?: MessageContext): Promise<void> {
    const started = Date.now();
    const data = message.message?.data;
    if (!isSearchUuid(data?.bookmarkId) || !isSearchUuid(data?.userId))
      throw new Error("Invalid Search repair message");
    const rebuilt = await this.db.transaction().execute(async (trx) => {
      if (context?.signal.aborted) throw context.signal.reason;
      const row = await trx
        .selectFrom("bookmarks")
        .select(["id", "search_document_version"])
        .where("id", "=", data.bookmarkId)
        .where("user_id", "=", data.userId)
        .forUpdate()
        .executeTakeFirst();
      if (row && row.search_document_version === 0)
        await rebuildSearchProjection(trx, row.id);
      if (context?.signal.aborted) throw context.signal.reason;
      await context?.dispose(trx, "delete");
      return Boolean(row && row.search_document_version === 0);
    });
    this.logger.log({
      event: "search_index_rebuilt",
      version: 2,
      requestId: String(message.msg_id),
      rebuilt,
      elapsedMs: Date.now() - started,
    });
  }
}
