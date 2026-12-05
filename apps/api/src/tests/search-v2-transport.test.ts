/** Real HTTP/auth/PG/AI-SDK cancellation; deterministic transport, not model quality. */
import { beforeAll, afterAll, it, expect } from "bun:test";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { sql, type Transaction } from "kysely";
import type {
  LanguageModelV2,
  LanguageModelV2StreamPart,
} from "@ai-sdk/provider";
import {
  AI,
  SearchV2Service,
  SearchTokenCodec,
  BookmarkRepositoryImpl,
  ContentChunkRepositoryImpl,
  ChunkingServiceImpl,
  parseSearchIntent,
  type Database,
  type EmbeddingService,
  type SearchV2Controls,
} from "@cosmic-dolphin/shared";
import {
  getTestDatabase,
  clearDatabase,
  closeTestDatabase,
} from "@cosmic-dolphin/shared/dist/test-utils/database";
import { registerSearchV2 } from "../routes/search-v2";
import { registerRateLimiting } from "../plugins/rate-limit";
import { config } from "../config/environment";

const db = getTestDatabase(),
  owner = randomUUID(),
  rateOwner = randomUUID(),
  api = Fastify();
let auth: ReturnType<typeof Bun.serve>, provider: ReturnType<typeof Bun.serve>;
let address: string,
  modelAddress: string,
  authCanceledAt = 0,
  modelCanceledAt = 0,
  authStarted = false,
  modelStarted = false,
  modelCalls = 0;
const vector = [1, ...Array(1535).fill(0)],
  signal = () => new AbortController().signal;
const controls: SearchV2Controls = {
  enabled: true,
  askEnabled: true,
  policy: {
    id: "transport-only",
    active: true,
    embeddingModel: "openai/text-embedding-3-small",
    ragModel: process.env.RAG_MODEL || "openai/gpt-4o-mini",
    dimension: 1536,
    normalization: "nfc-lowercase-v1",
    corpusHash: "b".repeat(64),
    relatedThreshold: 0.9,
    askThreshold: 0.9,
  },
  tokens: new SearchTokenCodec(
    "transport",
    new Map([["transport", Buffer.alloc(32, 4)]]),
  ),
};
const model: LanguageModelV2 = {
  specificationVersion: "v2",
  provider: "held-http-fixture",
  modelId: "held-http-fixture",
  supportedUrls: {},
  doGenerate: async () => {
    throw new Error("Stream only");
  },
  doStream: async ({ abortSignal }) => {
    modelCalls++;
    const response = await fetch(modelAddress, { signal: abortSignal }),
      reader = response.body!.getReader();
    return {
      stream: new ReadableStream<LanguageModelV2StreamPart>({
        async start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({ type: "text-start", id: "answer" });
          try {
            for (;;) {
              const next = await reader.read();
              if (next.done) break;
              controller.enqueue({
                type: "text-delta",
                id: "answer",
                delta: new TextDecoder().decode(next.value),
              });
            }
            controller.close();
          } catch (error) {
            controller.error(error);
          }
        },
        cancel: () => reader.cancel(),
      }),
    };
  },
};
class TransportAI extends AI {
  getModel() {
    return model;
  }
}
const embeddings: EmbeddingService = {
  getModelId: () => controls.policy.embeddingModel,
  embedText: async () => vector,
  embedTexts: async (texts) => texts.map(() => vector),
  embedTextsWithUsage: async (texts) => ({ value: texts.map(() => vector) }),
  embedTextWithUsage: async () => ({ value: vector }),
};
const service = new SearchV2Service(
  db,
  embeddings,
  new TransportAI(),
  controls,
  process.env.DATABASE_URL!,
);
const intent = parseSearchIntent({ query: "original trust", scope: {} });
const until = async (predicate: () => Promise<boolean> | boolean) => {
  const deadline = Date.now() + 1000;
  while (!(await predicate())) {
    if (Date.now() > deadline)
      throw new Error("Transport cancellation exceeded1s");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};
const post = (
  path: string,
  body: unknown,
  controller?: AbortController,
  token = "owner",
) =>
  fetch(address + path, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: controller?.signal,
  });
const postSocket = (
  path: string,
  body: unknown,
  controller: AbortController,
  token = "owner",
) => {
  const child = Bun.spawn(
    [
      "curl",
      "--no-buffer",
      "--silent",
      "--show-error",
      "--request",
      "POST",
      "--header",
      `Authorization: Bearer ${token}`,
      "--header",
      "Content-Type: application/json",
      "--data-binary",
      JSON.stringify(body),
      address + path,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  controller.signal.addEventListener("abort", () => child.kill("SIGTERM"), {
    once: true,
  });
  return child;
};
beforeAll(async () => {
  await clearDatabase(db);
  auth = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.headers.get("authorization") === "Bearer held-auth") {
        authStarted = true;
        await new Promise<void>((resolve) =>
          request.signal.addEventListener(
            "abort",
            () => {
              authCanceledAt = Date.now();
              resolve();
            },
            { once: true },
          ),
        );
      }
      return Response.json({
        id:
          request.headers.get("authorization") === "Bearer rate"
            ? rateOwner
            : owner,
      });
    },
  });
  config.SUPABASE_URL = auth.url.toString().replace(/\/$/, "");
  provider = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      modelStarted = true;
      request.signal.addEventListener(
        "abort",
        () => {
          modelCanceledAt = Date.now();
        },
        { once: true },
      );
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(" "));
          },
          cancel() {
            modelCanceledAt = Date.now();
          },
        }),
        { headers: { "Content-Type": "text/plain" } },
      );
    },
  });
  modelAddress = provider.url.toString();
  registerRateLimiting(api);
  await api.register(async (instance) => registerSearchV2(instance, service));
  address = await api.listen({ host: "127.0.0.1", port: 0 });
  const repo = new BookmarkRepositoryImpl(db),
    bookmark = await repo.create({
      user_id: owner,
      source_url: "https://transport.invalid/original",
      title: "Original trust",
    } as Parameters<typeof repo.create>[0]);
  await repo.insertScrapedUrlContents(bookmark.id, {
    title: "Original trust",
    content: "Original trust article passage.",
    metadata: { extraction: { provider: "user_paste", status: "complete" } },
  } as Parameters<typeof repo.insertScrapedUrlContents>[1]);
  const source = await db
    .selectFrom("scraped_url_contents")
    .selectAll()
    .where("bookmark_id", "=", bookmark.id)
    .executeTakeFirstOrThrow();
  const chunks = new ContentChunkRepositoryImpl(db),
    pieces = new ChunkingServiceImpl().chunkHtml(source.content),
    staged = await chunks.stageTextGeneration(
      source.id,
      source.search_text!,
      pieces,
      source.search_source_version,
      owner,
    );
  for (const id of staged.chunkIds)
    await chunks.updateTextChunkEmbedding(
      id,
      vector,
      controls.policy.embeddingModel,
    );
  await chunks.publishTextGeneration(
    source.id,
    staged.sourceVersion,
    staged.generation,
    controls.policy.embeddingModel,
    pieces.length,
    owner,
  );
});
afterAll(async () => {
  auth.stop(true);
  provider.stop(true);
  await api.close();
  await closeTestDatabase();
});
it("reaches held authentication HTTP transport within1s of client Abort", async () => {
  const controller = new AbortController(),
    request = postSocket(
      "/search/v2/query",
      { intent },
      controller,
      "held-auth",
    );
  await until(() => authStarted);
  const stopped = Date.now();
  controller.abort();
  expect(await request.exited).not.toBe(0);
  await until(() => authCanceledAt > 0);
  expect(authCanceledAt - stopped).toBeLessThan(1000);
  console.log(
    JSON.stringify({
      event: "transport_cancellation",
      kind: "auth_http",
      cancelMs: authCanceledAt - stopped,
    }),
  );
});
it("cancels an actual held PostgreSQL statement within1s of client Abort", async () => {
  const original = service.query.bind(service);
  const transactional = service as unknown as {
    transaction<T>(
      signal: AbortSignal,
      seconds: number,
      work: (trx: Transaction<Database>) => Promise<T>,
    ): Promise<T>;
  };
  service.query = async (_owner, _intent, _options, signal) =>
    transactional.transaction(signal, 30, async (trx) => {
      await sql`select pg_sleep(20) /* search cancellation fixture */`.execute(
        trx,
      );
      throw new Error("Expected abort");
    });
  try {
    const controller = new AbortController(),
      request = postSocket("/search/v2/query", { intent }, controller);
    const sleeping = async () =>
      Number(
        (
          await sql<{
            count: string;
          }>`select count(*) from pg_stat_activity where query like '%search cancellation fixture%' and wait_event='PgSleep'`.execute(
            db,
          )
        ).rows[0].count,
      );
    await until(async () => (await sleeping()) === 1);
    const stopped = Date.now();
    controller.abort();
    expect(await request.exited).not.toBe(0);
    await until(async () => (await sleeping()) === 0);
    expect(Date.now() - stopped).toBeLessThan(1000);
    console.log(
      JSON.stringify({
        event: "transport_cancellation",
        kind: "postgres",
        cancelMs: Date.now() - stopped,
      }),
    );
  } finally {
    service.query = original;
  }
});
it("propagates Ask Abort through the AI SDK to held model HTTP without paid retry", async () => {
  const page = await service.query(
      owner,
      intent,
      { limit: 20, mode: "literal" },
      signal(),
    ),
    controller = new AbortController();
  const response = postSocket(
    "/search/v2/ask",
    {
      intent,
      runId: randomUUID(),
      dateAnchor: page.dateAnchor,
      ownerRevision: page.ownerRevision,
    },
    controller,
  );
  const reader = response.stdout.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toContain(
    "event: start",
  );
  await until(() => modelStarted);
  const stopped = Date.now();
  controller.abort();
  await until(() => modelCanceledAt > 0);
  expect(modelCanceledAt - stopped).toBeLessThan(1000);
  expect(modelCalls).toBe(1);
  console.log(
    JSON.stringify({
      event: "transport_cancellation",
      kind: "model_http",
      cancelMs: modelCanceledAt - stopped,
      modelCalls,
    }),
  );
});
it("classifies unexpected SSE EOF with one framed terminal error", async () => {
  const original = service.ask.bind(service);
  service.ask = async function* (_owner, input) {
    yield {
      event: "start",
      runId: input.runId,
      sequence: 0,
      intent: input.intent,
      dateAnchor: input.dateAnchor,
      ownerRevision: input.ownerRevision,
      policyVersion: "transport-only",
      coverage: {
        literal: "ok",
        semantic: "ok",
        status: "complete",
        unembeddedSaves: 0,
      },
    };
  };
  try {
    const response = await post("/search/v2/ask", {
        intent,
        runId: randomUUID(),
        dateAnchor: new Date(),
        ownerRevision: "1",
      }),
      text = await response.text();
    expect(text.match(/event: error/g)).toHaveLength(1);
    expect(text).toContain('"code":"STREAM_INVALID"');
    expect(text.endsWith("\n\n")).toBe(true);
  } finally {
    service.ask = original;
  }
});
it("enforces separate per-owner60 Find/5 Ask allowances and bounded typed errors", async () => {
  for (let i = 0; i < 60; i++)
    expect(
      (
        await post(
          "/search/v2/query",
          { intent, mode: "literal" },
          undefined,
          "rate",
        )
      ).status,
    ).toBe(200);
  const rate = await post("/search/v2/query", { intent }, undefined, "rate");
  expect(rate.status).toBe(429);
  expect(Number(rate.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(((await rate.json()) as { code: string }).code).toBe("RATE_LIMITED");
  const revision = String(
    (
      await db
        .selectFrom("search_owner_revisions")
        .select("revision")
        .where("user_id", "=", rateOwner)
        .executeTakeFirst()
    )?.revision ?? "0",
  );
  for (let i = 0; i < 5; i++)
    expect(
      (
        await post(
          "/search/v2/ask",
          {
            intent,
            runId: randomUUID(),
            dateAnchor: new Date(),
            ownerRevision: revision,
          },
          undefined,
          "rate",
        )
      ).status,
    ).toBe(200);
  expect(
    (
      await post(
        "/search/v2/ask",
        {
          intent,
          runId: randomUUID(),
          dateAnchor: new Date(),
          ownerRevision: revision,
        },
        undefined,
        "rate",
      )
    ).status,
  ).toBe(429);
  const large = await post("/search/v2/evidence", {
    evidenceToken: "x".repeat(65536),
  });
  expect(large.status).toBe(413);
  expect(((await large.json()) as { code: string }).code).toBe(
    "PAYLOAD_TOO_LARGE",
  );
  expect(large.headers.get("cache-control")).toBe("private, no-store");
});
