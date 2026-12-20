import {
  SearchPageV2FromJSON,
  SearchEvidenceResponseV2FromJSON,
} from "@cosmic-dolphin/api-client";
import { beforeAll, afterAll, describe, it, expect } from "bun:test";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import {
  SearchV2Service,
  SearchTokenCodec,
  BookmarkRepositoryImpl,
  parseSearchIntent,
} from "@cosmic-dolphin/shared";
import type {
  AI,
  EmbeddingService,
  SearchV2Controls,
} from "@cosmic-dolphin/shared";
import {
  getTestDatabase,
  clearDatabase,
  closeTestDatabase,
} from "@cosmic-dolphin/shared/dist/test-utils/database";
import { registerRateLimiting } from "../plugins/rate-limit";
import { registerSearchV2 } from "../routes/search-v2";
import { config } from "../config/environment";

const owner = randomUUID(),
  foreign = randomUUID(),
  db = getTestDatabase(),
  server = Fastify({ logger: false }),
  auth = Fastify({ logger: false });
let address: string, bookmark: string;
beforeAll(async () => {
  await clearDatabase(db);
  auth.get("/auth/v1/user", (request, reply) =>
    request.headers.authorization === "Bearer walking-owner"
      ? { id: owner }
      : request.headers.authorization === "Bearer walking-foreign"
        ? { id: foreign }
        : reply.code(401).send({ error: "Invalid token" }),
  );
  config.SUPABASE_URL = await auth.listen({ host: "127.0.0.1", port: 0 });
  const controls: SearchV2Controls = {
    enabled: true,
    askEnabled: false,
    policy: {
      id: "walking-policy",
      active: false,
      embeddingModel: "openai/text-embedding-3-small",
      ragModel: "openai/gpt-4o-mini",
      normalization: "nfc-lowercase-v1",
      dimension: 1536,
      corpusHash: "",
      relatedThreshold: 1,
      askThreshold: 1,
    },
    tokens: new SearchTokenCodec(
      "walking",
      new Map([["walking", Buffer.alloc(32, 4)]]),
    ),
  };
  const embeddings = {
    getModelId: () => controls.policy.embeddingModel,
  } as EmbeddingService;
  const service = new SearchV2Service(
    db,
    embeddings,
    {} as AI,
    controls,
    process.env.DATABASE_URL!,
  );
  registerRateLimiting(server);
  await server.register(async (instance) => {
    await registerSearchV2(instance, service);
  });
  address = await server.listen({ host: "127.0.0.1", port: 0 });
  const repository = new BookmarkRepositoryImpl(db);
  const row = await repository.create({
    user_id: owner,
    source_url: "https://example.com/owned",
    title: "Original reading",
    user_note: "Only a retrieval note",
  } as Parameters<typeof repository.create>[0]);
  bookmark = row.id;
  await repository.insertScrapedUrlContents(row.id, {
    title: "Original reading",
    content: "<p>First paragraph.</p><p>Actual late body needle.</p>",
    metadata: { extraction: { provider: "user_paste", status: "complete" } },
  } as Parameters<typeof repository.insertScrapedUrlContents>[1]);
});
afterAll(async () => {
  await server.close();
  await auth.close();
  await closeTestDatabase();
});
const post = (path: string, body: unknown, token = "walking-owner") =>
  fetch(address + path, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
describe("authenticated Search V2 walking path", () => {
  it("Find → inspect evidence over real HTTP and disposable PostgreSQL", async () => {
    const response = await post("/search/v2/query", {
      intent: parseSearchIntent({ query: "late body", scope: {} }),
      mode: "literal",
      limit: 20,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const page = SearchPageV2FromJSON(await response.json());
    expect(page.hits.map((hit) => hit.bookmarkId)).toEqual([bookmark]);
    expect(page.hits[0].evidence.text).toContain("late body");
    const evidence = await post("/search/v2/evidence", {
      evidenceToken: page.hits[0].evidence.evidenceToken,
    });
    expect(evidence.status).toBe(200);
    expect(
      SearchEvidenceResponseV2FromJSON(await evidence.json()).evidence.origin,
    ).toBe("pasted_article");
    const denied = await post(
      "/search/v2/evidence",
      { evidenceToken: page.hits[0].evidence.evidenceToken },
      "walking-foreign",
    );
    expect(denied.status).toBe(400);
  });
  it("counts a save without vectors once and one without readable text never", async () => {
    const repository = new BookmarkRepositoryImpl(db);
    const save = async (contents: string[]) => {
      const row = await repository.create({
        user_id: foreign,
        source_url: `https://example.com/${randomUUID()}`,
        title: "Coverage",
      } as Parameters<typeof repository.create>[0]);
      for (const content of contents)
        await repository.insertScrapedUrlContents(row.id, {
          title: "Coverage",
          content,
          metadata: {},
        } as Parameters<typeof repository.insertScrapedUrlContents>[1]);
    };
    const unembedded = async () => {
      const response = await post(
        "/search/v2/query",
        {
          intent: parseSearchIntent({ query: "coverage", scope: {} }),
          mode: "literal",
          limit: 20,
        },
        "walking-foreign",
      );
      return SearchPageV2FromJSON(await response.json()).coverage
        .unembeddedSaves;
    };
    await save(["<p> </p>"]);
    await save([]);
    expect(await unembedded()).toBe(0);
    await save(["<p>First fetch.</p>", "<p>Second fetch.</p>"]);
    expect(await unembedded()).toBe(1);
  });
  it("rejects lost auth, invalid bounds, and unavailable Ask with typed errors", async () => {
    const missing = await fetch(address + "/search/v2/capabilities");
    expect(missing.status).toBe(401);
    expect(((await missing.json()) as { code: string }).code).toBe(
      "AUTH_REQUIRED",
    );
    const invalid = await post("/search/v2/query", {
      intent: { query: "x".repeat(501), scope: {} },
    });
    expect(invalid.status).toBe(400);
    expect(((await invalid.json()) as { code: string }).code).toBe(
      "INVALID_REQUEST",
    );
    const ask = await post("/search/v2/ask", {
      intent: parseSearchIntent({ query: "needle", scope: {} }),
      runId: randomUUID(),
      dateAnchor: new Date().toISOString(),
      ownerRevision: "1",
    });
    expect(ask.status).toBe(503);
    expect(((await ask.json()) as { code: string }).code).toBe(
      "ASK_UNAVAILABLE",
    );
  });
});
