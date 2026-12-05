import Fastify from "fastify";
import cors from "@fastify/cors";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import type {
  LanguageModelV2,
  LanguageModelV2StreamPart,
} from "@ai-sdk/provider";
import {
  AI,
  BookmarkRepositoryImpl,
  ContentChunkRepositoryImpl,
  ChunkingServiceImpl,
  SearchV2Service,
  SearchTokenCodec,
} from "@cosmic-dolphin/shared";
import type {
  EmbeddingService,
  SearchV2Controls,
} from "@cosmic-dolphin/shared";
import {
  getTestDatabase,
  clearDatabase,
} from "../packages/shared/src/test-utils/database";
import { config } from "../apps/api/src/config/environment";
import { registerRateLimiting } from "../apps/api/src/plugins/rate-limit";
import { registerSearchV2 } from "../apps/api/src/routes/search-v2";
import bookmarks from "../apps/api/src/routes/bookmarks";
import collections from "../apps/api/src/routes/collections";
import reading from "../apps/api/src/routes/reading";
import profiles from "../apps/api/src/routes/profile";
import shareKeys from "../apps/api/src/routes/share-keys";

const output = "/tmp/search-implementation-2026-12-04/runtime-fixture";
const corpus = JSON.parse(
  await readFile(
    new URL("./fixtures/search/corpus-and-key-v1.json", import.meta.url),
    "utf8",
  ),
);
type FixtureUser = {
  id: string;
  aud: string;
  role: string;
  email: string;
  email_confirmed_at: string;
  app_metadata: { provider: string; providers: string[] };
  user_metadata: { name: string };
  created_at: string;
};
type FixtureSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  user: FixtureUser;
};
let savedSessions: FixtureSession[] = [];
try {
  savedSessions = JSON.parse(
    await readFile(`${output}/sessions.json`, "utf8"),
  ).sessions;
} catch {}
const owner = corpus.ownerId,
  other = savedSessions[1]?.user.id ?? randomUUID(),
  db = getTestDatabase();
const reuse = process.argv.includes("--reuse");
if (!reuse) await clearDatabase(db);
const users: FixtureUser[] = [owner, other].map((id, index) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email: `search-${index}@fixture.invalid`,
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { name: index ? "Other owner" : "Search reader" },
  created_at: new Date().toISOString(),
}));
const vector = [1, ...Array(1535).fill(0)];
if (!reuse) {
  for (const user of users)
    await sql`insert into auth.users(id,email,raw_user_meta_data) values(${user.id},${user.email},${JSON.stringify(user.user_metadata)}::jsonb) on conflict(id) do nothing`.execute(
      db,
    );
  for (const item of corpus.collections)
    await db
      .insertInto("collections")
      .values({
        id: item.id,
        user_id: owner,
        name: item.name,
        parent_id: item.parentId ?? null,
      })
      .execute();
  const repository = new BookmarkRepositoryImpl(db),
    chunks = new ContentChunkRepositoryImpl(db),
    chunking = new ChunkingServiceImpl();
  for (const document of [...corpus.documents, ...corpus.controls]) {
    await repository.create({
      id: document.id,
      user_id: owner,
      source_url: document.sourceUrl,
      title: document.title,
      user_note: document.note ?? null,
      is_archived: document.isArchived ?? false,
      read_at: document.isRead ? new Date() : null,
      created_at: new Date(document.savedAt ?? corpus.dateAnchor),
      collection_id: document.collectionId ?? null,
      cosmic_tags: document.tags ?? null,
      is_private_link: document.isPrivateLink ?? false,
      processing_status: document.processingStatus ?? "completed",
    } as any);
    if (!document.body) continue;
    await repository.insertScrapedUrlContents(document.id, {
      title: document.title,
      content: document.body,
      metadata:
        document.origin === "pasted_article"
          ? { extraction: { provider: "user_paste", status: "complete" } }
          : document.origin === "extracted_article"
            ? { extraction: { provider: "direct", status: "complete" } }
            : {},
    } as any);
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", document.id)
      .executeTakeFirstOrThrow();
    const pieces = chunking.chunkHtml(document.body),
      generation = await chunks.stageTextGeneration(
        source.id,
        source.search_text!,
        pieces,
        source.search_source_version,
        owner,
      );
    for (const id of generation.chunkIds)
      await chunks.updateTextChunkEmbedding(
        id,
        vector,
        "openai/text-embedding-3-small",
      );
    await chunks.publishTextGeneration(
      source.id,
      generation.sourceVersion,
      generation.generation,
      "openai/text-embedding-3-small",
      generation.chunkIds.length,
      owner,
    );
  }
}
const token = (id: string) =>
  [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: id,
        exp: Math.floor(Date.now() / 1000) + 86400,
        aud: "authenticated",
        role: "authenticated",
      }),
    ).toString("base64url"),
    Buffer.alloc(32, 7).toString("base64url"),
  ].join(".");
let sessions: FixtureSession[] = users.map((user) => ({
  access_token: token(user.id),
  refresh_token: `fixture-refresh-${user.id}`,
  token_type: "bearer",
  expires_in: 86400,
  expires_at: Math.floor(Date.now() / 1000) + 86400,
  user,
}));
const priorSessions = savedSessions;
if (reuse)
  sessions = priorSessions.map((session: (typeof sessions)[number]) => ({
    ...session,
    access_token:
      session.access_token.split(".").slice(0, 2).join(".") +
      "." +
      Buffer.alloc(32, 7).toString("base64url"),
  }));
const auth = Fastify({ logger: false });
auth.removeContentTypeParser("application/json");
auth.addContentTypeParser(
  "application/json",
  { parseAs: "string" },
  (request, body, done) => {
    if (!body && request.url.startsWith("/auth/v1/logout")) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(String(body)));
    } catch (error) {
      done(error instanceof Error ? error : new Error("Invalid fixture JSON"));
    }
  },
);
await auth.register(cors, { origin: true, credentials: true });
auth.get("/auth/v1/user", (request, reply) => {
  const session = sessions.find(
    (session) =>
      request.headers.authorization === `Bearer ${session.access_token}` ||
      priorSessions.some(
        (prior: any) =>
          prior.user.id === session.user.id &&
          request.headers.authorization === `Bearer ${prior.access_token}`,
      ),
  );
  return session
    ? session.user
    : reply.code(401).send({ msg: "Invalid fixture token" });
});
auth.post<{ Body: { email?: string; refresh_token?: string } }>(
  "/auth/v1/token",
  (request, reply) => {
    const session = sessions.find(
      (session) =>
        session.user.email === request.body.email ||
        session.refresh_token === request.body.refresh_token,
    );
    return session ?? reply.code(401).send({ msg: "Unknown fixture account" });
  },
);
auth.post("/auth/v1/logout", (_request, reply) => reply.code(204).send());
auth.get("/auth/v1/health", () => ({
  name: "search-auth-fixture",
  synthetic: true,
}));
await auth.listen({ host: "0.0.0.0", port: 5499 });
config.SUPABASE_URL = "http://127.0.0.1:5499";
config.SUPABASE_SERVICE_ROLE_KEY = "search-fixture-anon";
config.FRONTEND_ORIGINS = [
  "http://localhost:3001",
  "http://localhost:3081",
  "http://127.0.0.1:3081",
];
const model: LanguageModelV2 = {
  specificationVersion: "v2",
  provider: "search-fixture",
  modelId: "search-fixture-cited",
  supportedUrls: {},
  doGenerate: async () => {
    throw new Error("Fixture streams only");
  },
  doStream: async ({ abortSignal }) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stream = new ReadableStream<LanguageModelV2StreamPart>({
      start(controller) {
        controller.enqueue({ type: "stream-start", warnings: [] });
        controller.enqueue({ type: "text-start", id: "answer" });
        const parts = [
          "This is a deterministic ",
          "transport fixture ",
          "with an original passage citation. [1]",
        ];
        const send = () => {
          if (abortSignal?.aborted) {
            controller.error(new Error("Aborted fixture model"));
            return;
          }
          const part = parts.shift();
          if (part) {
            controller.enqueue({
              type: "text-delta",
              id: "answer",
              delta: part,
            });
            timer = setTimeout(send, 350);
          } else {
            controller.enqueue({ type: "text-end", id: "answer" });
            controller.enqueue({
              type: "finish",
              finishReason: "stop",
              usage: { inputTokens: 100, outputTokens: 18, totalTokens: 118 },
            });
            controller.close();
          }
        };
        timer = setTimeout(send, 350);
      },
      cancel() {
        clearTimeout(timer);
      },
    });
    return { stream };
  },
};
class FixtureAI extends AI {
  getModel() {
    return model;
  }
}
const embeddings = {
  getModelId: () => "openai/text-embedding-3-small",
  embedTextWithUsage: async (
    _text: string,
    options?: { signal?: AbortSignal },
  ) => {
    if (options?.signal?.aborted) throw new Error("Aborted fixture embedding");
    return { value: vector };
  },
} as EmbeddingService;
const controls: SearchV2Controls = {
  enabled: true,
  askEnabled: true,
  policy: {
    id: "transport-fixture",
    active: true,
    embeddingModel: embeddings.getModelId(),
    ragModel: process.env.RAG_MODEL || "openai/gpt-4o-mini",
    normalization: "nfc-lowercase-v1",
    dimension: 1536,
    corpusHash: "f".repeat(64),
    relatedThreshold: 0.9,
    askThreshold: 0.9,
  },
  tokens: new SearchTokenCodec(
    "fixture",
    new Map([["fixture", Buffer.alloc(32, 9)]]),
  ),
};
const api = Fastify({ logger: false });
await api.register(cors, { origin: true, credentials: true });
registerRateLimiting(api);
api.get("/health", () => ({
  status: "ok",
  synthetic: true,
  proof: "local transport and UI fixture; no model quality claim",
}));
await api.register(
  async (instance) => {
    await registerSearchV2(
      instance,
      new SearchV2Service(
        db,
        embeddings,
        new FixtureAI(),
        controls,
        process.env.DATABASE_URL!,
      ),
    );
    await instance.register(bookmarks);
    await instance.register(collections);
    await instance.register(reading);
    await instance.register(profiles);
    await instance.register(shareKeys);
  },
  { prefix: "/api/v1" },
);
await api.listen({ host: "0.0.0.0", port: 5489 });
await mkdir(output, { recursive: true });
await writeFile(
  `${output}/sessions.json`,
  JSON.stringify(
    {
      synthetic: true,
      sessions,
      api: "http://127.0.0.1:5489/api/v1",
      supabase: "http://127.0.0.1:5499",
      anonKey: "search-fixture-anon",
    },
    null,
    2,
  ),
  { mode: 0o600 },
);
await writeFile(
  `${output}/web.env`,
  "NEXT_PUBLIC_API_URL=http://127.0.0.1:5489/api/v1\nNEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5499\nNEXT_PUBLIC_SUPABASE_ANON_KEY=search-fixture-anon\n",
);
await writeFile(
  `${output}/native.env`,
  "EXPO_PUBLIC_API_URL=http://127.0.0.1:5489\nEXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:5499\nEXPO_PUBLIC_SUPABASE_ANON_KEY=search-fixture-anon\n",
);
console.log(
  `Search runtime fixture ready on API5489/auth5499. Session file ${output}/sessions.json. DB5458 held read-only for client proof.`,
);
for (const name of ["SIGINT", "SIGTERM"] as const)
  process.once(name, async () => {
    await api.close();
    await auth.close();
    await db.destroy();
    process.exit(0);
  });
