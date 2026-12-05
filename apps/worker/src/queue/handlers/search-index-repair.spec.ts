import { afterAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { BookmarkRepositoryImpl } from "@cosmic-dolphin/shared";
import {
  getTestDatabase,
  closeTestDatabase,
} from "@cosmic-dolphin/shared/dist/test-utils/database";
import { SearchIndexRepairHandler } from "./search-index-repair.handler";
import type { MessageContext } from "../interfaces/message-handler.interface";
import type { QueueMessage } from "../../types/queue.types";

const db = getTestDatabase(),
  repository = new BookmarkRepositoryImpl(db),
  handler = new SearchIndexRepairHandler(db);
afterAll(closeTestDatabase);

test("repairs current legacy fields and acknowledges the actual pgmq message atomically; transferred ownership stays untouched", async () => {
  const owner = randomUUID();
  const row = await repository.create({
    user_id: owner,
    source_url: "https://repair.invalid/original",
    title: "Before",
  } as Parameters<typeof repository.create>[0]);
  await db
    .updateTable("bookmarks")
    .set({ user_note: "Current legacy owner note" })
    .where("id", "=", row.id)
    .execute();
  const queued = (
    await sql<{
      msg_id: number;
      message: QueueMessage["message"];
    }>`select msg_id,message from pgmq.q_bookmarks where message->>'type'='search_index_repair' and message->'data'->>'bookmarkId'=${row.id} order by msg_id desc limit 1`.execute(
      db,
    )
  ).rows[0];
  expect(queued).toBeDefined();
  const message: QueueMessage = {
    ...queued,
    read_ct: 1,
    enqueued_at: new Date(),
    vt: new Date(),
  };
  let disposals = 0;
  const context: MessageContext = {
    finalAttempt: false,
    signal: new AbortController().signal,
    async dispose(trx, how) {
      expect(how).toBe("delete");
      await sql`select pgmq.delete('bookmarks',${message.msg_id}::bigint)`.execute(
        trx,
      );
      disposals++;
    },
  };
  await handler.handle(message, context);
  const current = await db
    .selectFrom("bookmarks")
    .select(["search_document", "search_document_version", "user_note"])
    .where("id", "=", row.id)
    .executeTakeFirstOrThrow();
  expect(current.search_document).toContain("current legacy owner note");
  expect(current.user_note).toBe("Current legacy owner note");
  expect(current.search_document_version).toBe(1);
  expect(disposals).toBe(1);
  expect(
    (
      await sql`select 1 from pgmq.q_bookmarks where msg_id=${message.msg_id}`.execute(
        db,
      )
    ).rows,
  ).toHaveLength(0);
  const other = randomUUID();
  await db
    .updateTable("bookmarks")
    .set({ user_id: other, user_note: "New owner text" })
    .where("id", "=", row.id)
    .execute();
  await handler.handle(message, {
    ...context,
    dispose: async () => {
      disposals++;
    },
  });
  expect((await repository.findById(row.id))?.user_note).toBe("New owner text");
  expect(disposals).toBe(2);
  const controller = new AbortController();
  controller.abort();
  await expect(
    handler.handle(message, { ...context, signal: controller.signal }),
  ).rejects.toThrow();
  expect(disposals).toBe(2);
});
