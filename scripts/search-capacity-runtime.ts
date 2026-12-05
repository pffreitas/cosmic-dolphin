import Fastify from "fastify";
import { createServer, request as httpRequest } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import {
  AI,
  createDatabase,
  SearchV2Service,
  SearchTokenCodec,
  type EmbeddingService,
  type SearchV2Controls,
} from "@cosmic-dolphin/shared";
import {
  Configuration,
  SearchV2Api,
  type SearchPageV2,
} from "@cosmic-dolphin/api-client";
import type {
  LanguageModelV2,
  LanguageModelV2StreamPart,
} from "@ai-sdk/provider";
import { registerSearchV2 } from "../apps/api/src/routes/search-v2";
import { registerRateLimiting } from "../apps/api/src/plugins/rate-limit";
import { config } from "../apps/api/src/config/environment";

// Actual SQL/API/proxy/client capacity. Dense fixture vectors do not measure relevance.
const option = (name: string, fallback: string) =>
  process.argv.includes(name)
    ? process.argv[process.argv.indexOf(name) + 1]
    : fallback;
const output = option("--output", "/tmp/search-capacity-runtime");
const baseUrl = option("--origin", "http://127.0.0.1:5462");
const databaseUrl = process.env.DATABASE_URL!;
const target = new URL(databaseUrl);
if (
  !["5460", "5432"].includes(target.port) ||
  target.pathname !== "/postgres" ||
  !process.env.SEARCH_CAPACITY_OWNED
)
  throw new Error("Capacity requires the explicitly owned disposable database");
const db = createDatabase(databaseUrl);
const marker = await sql`select 1 from __test_database_marker limit 1`.execute(
  db,
);
if (!marker.rows.length) throw new Error("Capacity database marker missing");
const owners = (
  await sql<{
    owner: string;
    saves: string;
    chunks: string;
  }>`select b.user_id owner,count(distinct b.id)::text saves,count(c.id)::text chunks from bookmarks b join scraped_url_contents s on s.bookmark_id=b.id join content_chunks c on c.scraped_content_id=s.id group by b.user_id order by b.user_id`.execute(
    db,
  )
).rows;
if (
  owners.length !== 10 ||
  owners.some((row) => Number(row.saves) < 10000 || Number(row.chunks) < 250000)
)
  throw new Error("Actual corpus capacity counts are insufficient");
const vectorText = (
  await sql<{
    embedding: string;
  }>`select embedding::text from search_capacity_vectors where id=0`.execute(db)
).rows[0].embedding;
const vector = JSON.parse(vectorText) as number[];
const controls: SearchV2Controls = {
  enabled: true,
  askEnabled: true,
  policy: {
    id: "capacity-only-inactive-in-product",
    active: true,
    embeddingModel: "openai/text-embedding-3-small",
    ragModel: "openai/gpt-4o-mini",
    normalization: "nfc-lowercase-v1",
    dimension: 1536,
    corpusHash: "c".repeat(64),
    relatedThreshold: -1,
    askThreshold: -1,
  },
  tokens: new SearchTokenCodec(
    "capacity",
    new Map([["capacity", Buffer.alloc(32, 9)]]),
  ),
};
process.env.RAG_MODEL = controls.policy.ragModel;
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

if (process.argv.includes("--explain")) {
  await mkdir(output, { recursive: true });
  const owner = owners[0].owner;
  const ids = (
    await db
      .selectFrom("bookmarks")
      .select("id")
      .where("user_id", "=", owner)
      .execute()
  ).map((row) => row.id);
  const plans: Record<string, unknown> = {};
  for (const correlated of [true, false]) {
    const query = sql`explain(analyze,buffers,format json) with scoped as materialized(select b.id from bookmarks b where b.user_id=${owner} and b.id=any(${ids}::uuid[]) and b.search_document_version=1), indexed as materialized(select b.id from bookmarks b join scoped s on s.id=b.id where b.search_document &@ 'capacity' and b.search_document &@ 'original' and position('capacity' in b.search_document)>0 and position('original' in b.search_document)>0) select id from indexed union select b.id from bookmarks b join scoped s on s.id=b.id where position('capacity' in b.search_document)>0 and position('original' in b.search_document)>0 ${correlated ? sql`and not exists(select 1 from indexed i where i.id=b.id)` : sql``}`;
    plans[correlated ? "priorLiteral" : "literal"] = (
      await query.execute(db)
    ).rows;
  }
  plans.semantic = (
    await sql`explain(analyze,buffers,format json) with scoped as materialized(select b.id,b.created_at,s.id source_id,s.search_source_version,s.active_chunk_generation from bookmarks b join scraped_url_contents s on s.bookmark_id=b.id where b.user_id=${owner} and b.id=any(${ids}::uuid[])) select s.id,max(1-(t.embedding <=> ${vectorText}::vector)) score from scoped s join content_chunks c on c.scraped_content_id=s.source_id join text_chunks t on t.chunk_id=c.id where c.chunk_type='text' and c.source_version=s.search_source_version and c.generation=s.active_chunk_generation and t.embedding_model=${controls.policy.embeddingModel} and t.embedding is not null group by s.id,s.created_at having max(1-(t.embedding <=> ${vectorText}::vector))>=-1 order by score desc,s.created_at desc,s.id asc`.execute(
      db,
    )
  ).rows;
  await writeFile(
    `${output}/explain.json`,
    JSON.stringify(
      {
        boundary:
          "Actual same-shape scoped SQL, one owner, no concurrent benchmark; timings are diagnostic",
        plans,
      },
      null,
      2,
    ),
  );
  await db.destroy();
} else if (process.argv.includes("--serve")) {
  const auth = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const owner = request.headers.get("authorization")?.slice(7);
      return owners.some((row) => row.owner === owner)
        ? Response.json({ id: owner })
        : Response.json({}, { status: 401 });
    },
  });
  config.SUPABASE_URL = auth.url.toString().replace(/\/$/, "");
  const embedding: EmbeddingService = {
    getModelId: () => controls.policy.embeddingModel,
    embedText: async () => vector,
    embedTexts: async (texts) => texts.map(() => vector),
    embedTextWithUsage: async () => ({ value: vector }),
    embedTextsWithUsage: async (texts) => ({ value: texts.map(() => vector) }),
  };
  const model: LanguageModelV2 = {
    specificationVersion: "v2",
    provider: "capacity-transport-fixture",
    modelId: "capacity-transport-fixture",
    supportedUrls: {},
    doGenerate: async () => {
      throw new Error("Streaming only");
    },
    doStream: async () => ({
      stream: new ReadableStream<LanguageModelV2StreamPart>({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({ type: "text-start", id: "prose" });
          controller.enqueue({
            type: "text-delta",
            id: "prose",
            delta: "The original article describes exact search load [1].",
          });
          controller.enqueue({ type: "text-end", id: "prose" });
          controller.enqueue({
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 64, outputTokens: 12, totalTokens: 76 },
          });
          controller.close();
        },
      }),
    }),
  };
  class CapacityAI extends AI {
    getModel() {
      return model;
    }
  }
  const api = Fastify({
    logger: {
      level: "info",
      serializers: {
        req: (request) => ({
          method: request.method,
          route: request.routeOptions?.url,
        }),
      },
    },
  });
  registerRateLimiting(api);
  const realModel = process.argv.includes("--real-model");
  const service = new SearchV2Service(
    db,
    embedding,
    realModel ? new AI() : new CapacityAI(),
    controls,
    databaseUrl,
  );
  if (process.argv.includes("--profile")) {
    const methods = service as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >;
    for (const name of [
      "snapshot",
      "literal",
      "unembedded",
      "semantic",
      "hydrate",
      "passageStarts",
    ]) {
      const original = methods[name].bind(service);
      methods[name] = async (...args) => {
        const started = performance.now();
        let succeeded = false;
        try {
          const result = await original(...args);
          succeeded = true;
          return result;
        } finally {
          console.log(
            JSON.stringify({
              event: "capacity_stage",
              stage: name,
              succeeded,
              elapsedMs: performance.now() - started,
            }),
          );
        }
      };
    }
  }
  await registerSearchV2(api, service);
  api.get("/capacity-health", () => ({
    runtime: process.platform,
    bun: Bun.version,
    controlledModel: !realModel,
    owners: owners.length,
  }));
  await api.listen({ host: "0.0.0.0", port: 5462 });
  process.on("SIGTERM", async () => {
    auth.stop(true);
    await api.close();
    await db.destroy();
    process.exit(0);
  });
} else {
  await mkdir(output, { recursive: true });
  const identities = new Map(
    (await db.selectFrom("bookmarks").select(["id", "user_id"]).execute()).map(
      (row) => [row.id, row.user_id],
    ),
  );
  const proxy = createServer(async (incoming, outgoing) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks);
    await pause(25 + (body.length / 625000) * 1000);
    const upstream = httpRequest(
      new URL(incoming.url!, baseUrl),
      { method: incoming.method, headers: incoming.headers },
      async (response) => {
        outgoing.writeHead(response.statusCode!, response.headers);
        let first = true;
        try {
          for await (const chunk of response) {
            await pause((first ? 25 : 0) + (chunk.length / 625000) * 1000);
            first = false;
            if (!outgoing.write(chunk))
              await new Promise<void>((resolve) =>
                outgoing.once("drain", resolve),
              );
          }
          outgoing.end();
        } catch {
          outgoing.destroy();
        }
      },
    );
    upstream.on("error", () => {
      if (!outgoing.headersSent) outgoing.writeHead(502);
      outgoing.end();
    });
    outgoing.on("close", () => upstream.destroy());
    upstream.end(body);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const address = proxy.address();
  if (!address || typeof address === "string")
    throw new Error("Proxy address unavailable");
  const proxyUrl = `http://127.0.0.1:${address.port}`;
  type Observation = {
    run: number;
    ownerOrdinal: number;
    scope: string;
    elapsedMs: number;
    status: number;
    returnedIds: string[];
    ownerAdmissionValid: boolean;
    duplicateIds: number;
    coverage?: SearchPageV2["coverage"];
    code?: string;
    bytes: number;
    serverElapsedMs?: number;
  };
  const observations: Observation[] = [];
  const rounds =
    process.argv.includes("--profile-sample") ||
    process.argv.includes("--ask-only")
      ? 1
      : Number(option("--rounds", "5"));
  if (
    !Number.isInteger(rounds) ||
    rounds < 1 ||
    (!process.argv.includes("--profile-sample") &&
      !process.argv.includes("--ask-only") &&
      rounds < 5) ||
    rounds > 10
  )
    throw new Error("Use five to ten bounded repeated runs");
  let lastPages = new Map<string, SearchPageV2>();
  try {
    const health = (await (
      await fetch(baseUrl + "/capacity-health")
    ).json()) as { controlledModel: boolean };
    await writeFile(`${output}/health.json`, JSON.stringify(health, null, 2));
    for (let run = 0; run < rounds; run++)
      for (const scope of ["broad", "narrow"] as const) {
        await Promise.all(
          owners.map(async ({ owner }, ownerOrdinal) => {
            const started = performance.now();
            let bytes = 0,
              status = 0;
            const api = new SearchV2Api(
              new Configuration({
                basePath: proxyUrl,
                accessToken: owner,
                fetchApi: async (input, init) => {
                  const response = await fetch(input, {
                    ...init,
                    signal: AbortSignal.timeout(10000),
                  });
                  status = response.status;
                  bytes = Number(response.headers.get("content-length") ?? 0);
                  return response;
                },
              }),
            );
            try {
              const page = await api.searchV2Query({
                searchQueryRequestV2: {
                  intent: {
                    query: "capacity original",
                    scope: {
                      archive: "all",
                      dateRange: "any",
                      readStatus: "all",
                      ...(scope === "narrow" ? { tag: "narrow" } : {}),
                    },
                  },
                  mode: "hybrid",
                  limit: 20,
                },
              });
              const ids = page.hits.map((hit) => hit.bookmarkId);
              observations.push({
                run,
                ownerOrdinal,
                scope,
                elapsedMs: performance.now() - started,
                status,
                returnedIds: ids,
                ownerAdmissionValid: ids.every(
                  (id) => identities.get(id) === owner,
                ),
                duplicateIds: ids.length - new Set(ids).size,
                coverage: page.coverage,
                bytes: bytes || Buffer.byteLength(JSON.stringify(page)),
              });
              lastPages.set(owner, page);
            } catch (error) {
              const response =
                error && typeof error === "object" && "response" in error
                  ? (error.response as Response)
                  : undefined;
              const code = response
                ? (
                    (await response.json().catch(() => ({}))) as {
                      code?: string;
                    }
                  ).code
                : "CLIENT_TIMEOUT_OR_TRANSPORT";
              observations.push({
                run,
                ownerOrdinal,
                scope,
                elapsedMs: performance.now() - started,
                status,
                returnedIds: [],
                ownerAdmissionValid: true,
                duplicateIds: 0,
                code,
                bytes,
              });
            }
          }),
        );
        await writeFile(
          `${output}/observations.json`,
          JSON.stringify(observations, null, 2),
        );
        console.log(
          JSON.stringify({
            event: "capacity_round_complete",
            run,
            scope,
            samples: observations.length,
            failures: observations.filter((row) => row.status !== 200).length,
          }),
        );
      }
    if (process.argv.includes("--page-proof")) {
      const pagination: {
        ownerOrdinal: number;
        pages: number;
        expected: number;
        retrieved: number;
        unique: number;
        complete: boolean;
        error?: string;
      }[] = [];
      await Promise.all(
        owners.map(async ({ owner }, ownerOrdinal) => {
          let page = lastPages.get(owner),
            pages = 1;
          const expected = (
            await db
              .selectFrom("bookmarks")
              .select("id")
              .where("user_id", "=", owner)
              .where(sql<boolean>`cosmic_tags @> array['narrow']`)
              .execute()
          ).map((row) => row.id);
          const ids = page?.hits.map((hit) => hit.bookmarkId) ?? [];
          let error: string | undefined;
          const api = new SearchV2Api(
            new Configuration({ basePath: proxyUrl, accessToken: owner }),
          );
          try {
            while (page?.hasMore && pages < 60) {
              page = await api.searchV2Query({
                searchQueryRequestV2: {
                  intent: page.intent,
                  cursor: page.nextCursor,
                  mode: "hybrid",
                  limit: 20,
                },
              });
              ids.push(...page.hits.map((hit) => hit.bookmarkId));
              pages++;
            }
          } catch {
            error = "CONTINUATION_FAILED";
          }
          const unique = new Set(ids);
          pagination.push({
            ownerOrdinal,
            pages,
            expected: expected.length,
            retrieved: ids.length,
            unique: unique.size,
            complete:
              !error &&
              !page?.hasMore &&
              ids.length === expected.length &&
              unique.size === expected.length &&
              expected.every((id) => unique.has(id)),
            error,
          });
        }),
      );
      await writeFile(
        `${output}/pagination-identities.json`,
        JSON.stringify(
          {
            scope: "complete narrow-tag owner corpus, not total library count",
            observations: pagination,
          },
          null,
          2,
        ),
      );
    }
    const ask: {
      ownerOrdinal: number;
      status: number;
      firstAttributedProseMs?: number;
      elapsedMs: number;
      terminal?: string;
      sourceIds: string[];
      ownerAdmissionValid: boolean;
    }[] = [];
    await Promise.all(
      owners.map(async ({ owner }, ownerOrdinal) => {
        const page = lastPages.get(owner);
        if (!page) return;
        const started = performance.now(),
          sourceIds: string[] = [];
        let first: number | undefined, terminal: string | undefined;
        const response = await fetch(proxyUrl + "/search/v2/ask", {
          method: "POST",
          headers: {
            authorization: `Bearer ${owner}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            intent: page.intent,
            runId: randomUUID(),
            dateAnchor: page.dateAnchor,
            ownerRevision: page.ownerRevision,
          }),
          signal: AbortSignal.timeout(65000),
        });
        const reader = response.body!.getReader(),
          decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          buffer += decoder.decode(next.value, { stream: true });
          let end: number;
          while ((end = buffer.indexOf("\n\n")) >= 0) {
            const frame = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const data = frame
              .split("\n")
              .find((line) => line.startsWith("data: "));
            if (!data) continue;
            const event = JSON.parse(data.slice(6));
            if (event.event === "sources")
              sourceIds.push(
                ...event.sources.map(
                  (source: { bookmarkId: string }) => source.bookmarkId,
                ),
              );
            if (event.event === "delta" && first === undefined)
              first = performance.now() - started;
            if (event.event === "done" || event.event === "error")
              terminal = event.event === "done" ? event.outcome : event.code;
          }
        }
        ask.push({
          ownerOrdinal,
          status: response.status,
          firstAttributedProseMs: first,
          elapsedMs: performance.now() - started,
          terminal,
          sourceIds,
          ownerAdmissionValid: sourceIds.every(
            (id) => identities.get(id) === owner,
          ),
        });
      }),
    );
    await writeFile(
      `${output}/ask-observations.json`,
      JSON.stringify(
        { controlledModel: health.controlledModel, observations: ask },
        null,
        2,
      ),
    );
    const percentile = (values: number[], fraction: number) =>
      values.length
        ? [...values].sort((a, b) => a - b)[
            Math.ceil(values.length * fraction) - 1
          ]
        : null;
    await writeFile(
      `${output}/metrics.json`,
      JSON.stringify(
        {
          claim:
            "Actual exact SQL/Linux API/proxy/generated-client capacity; controlled model timings are not provider acceptance",
          environment: {
            rttMs: 50,
            megabitsPerSecond: 5,
            concurrentOwners: 10,
            rounds,
            firstRun: "unwarmed API; DB seeded/analyzed, not an OS-cold claim",
          },
          counts: owners.map(({ saves, chunks }) => ({ saves, chunks })),
          samples: observations.length,
          failures: observations.filter((row) => row.status !== 200).length,
          ownerAdmissionViolations: observations.filter(
            (row) => !row.ownerAdmissionValid,
          ).length,
          duplicateIds: observations.reduce(
            (sum, row) => sum + row.duplicateIds,
            0,
          ),
          successfulSamples: observations.filter((row) => row.status === 200)
            .length,
          findAllP95Ms: percentile(
            observations.map((row) => row.elapsedMs),
            0.95,
          ),
          findSuccessP95Ms: percentile(
            observations
              .filter((row) => row.status === 200)
              .map((row) => row.elapsedMs),
            0.95,
          ),
          runRanges: Array.from({ length: rounds }, (_, run) => ({
            run,
            p50Ms: percentile(
              observations
                .filter((row) => row.run === run)
                .map((row) => row.elapsedMs),
              0.5,
            ),
            p95Ms: percentile(
              observations
                .filter((row) => row.run === run)
                .map((row) => row.elapsedMs),
              0.95,
            ),
          })),
          controlledAskFirstProseP95Ms: percentile(
            ask.flatMap((row) =>
              row.firstAttributedProseMs === undefined
                ? []
                : [row.firstAttributedProseMs],
            ),
            0.95,
          ),
        },
        null,
        2,
      ),
    );
  } finally {
    proxy.closeAllConnections();
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
    await db.destroy();
  }
}
