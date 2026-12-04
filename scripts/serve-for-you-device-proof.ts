/** Loopback-only, fictional auth; business routes use real services and task-owned SQL.
 * DATABASE_URL must name for_you_mac_e98e3a9. Never run alongside truncating tests.
 * POST /proof controls failure/held transport; GET /proof retains request and SQL evidence.
 */
import Fastify from "fastify";
import { sql } from "kysely";
import { createClient } from "@supabase/supabase-js";
import { createServiceContainer } from "@cosmic-dolphin/shared";
import { getTestDatabase, closeTestDatabase } from "@cosmic-dolphin/shared/dist/test-utils/database";
import { registerFeedRoutes } from "../apps/api/src/routes/feed";
import { registerBookmarkRoutes } from "../apps/api/src/routes/bookmarks";
import { registerPicksRoutes } from "../apps/api/src/routes/picks";
const target = new URL(process.env.DATABASE_URL!);
if (target.hostname !== "127.0.0.1" || target.port !== "5433" || target.pathname !== "/for_you_mac_e98e3a9") throw new Error("Task-owned loopback database required");
const db = getTestDatabase();
const app = Fastify();
const ids = { a: crypto.randomUUID(), b: crypto.randomUUID(), author: crypto.randomUUID() };
const users = Object.fromEntries(Object.entries(ids).map(([key, id]) => [id, {
  id, aud: "authenticated", role: "authenticated", email: `${key}@example.invalid`,
  app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { name: `Proof ${key.toUpperCase()}` },
  created_at: new Date().toISOString(), email_confirmed_at: new Date().toISOString(),
}]));
const token = (id: string) => [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ sub: id, aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now()/1000)+86400, iat: Math.floor(Date.now()/1000) })).toString("base64url"), Buffer.from("fictional-proof-signature").toString("base64url")].join(".");
const ownerFor = (header?: string) => {
  try { const id = JSON.parse(Buffer.from((header ?? "").replace(/^Bearer /, "").split(".")[1], "base64url").toString()).sub; return users[id] ? id : undefined; } catch { return undefined; }
};
const authenticate = async (request: any, reply: any) => {
  request.userId = ownerFor(request.headers.authorization);
  if (!request.userId) return reply.code(401).send({ error: "Fictional proof login required" });
};
let mode = "recovered";
let failRead = false, failFeed = false, holdRead = false, holdFeed = false;
const held = new Map<string, (() => void)[]>();
const events: { method: string; path: string; owner?: string; status?: number; phase: string }[] = [];
const waitHeld = (key: string) => new Promise<void>(resolve => held.set(key, [...held.get(key) ?? [], resolve]));
const release = () => { for (const callbacks of held.values()) callbacks.forEach(fn => fn()); held.clear(); holdRead = holdFeed = false; };
const services = createServiceContainer(createClient("http://127.0.0.1:3039", "fictional-local-key"), db, "test");
app.addHook("onRequest", async (request, reply) => {
  reply.header("Access-Control-Allow-Origin", "*").header("Access-Control-Allow-Headers", "authorization,apikey,content-type,x-client-info,x-supabase-api-version").header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  if (request.method === "OPTIONS") return reply.code(204).send();
});
app.addHook("preHandler", async (request, reply) => {
  if (!request.url.startsWith("/api/v1")) return;
  const path = request.url.split("?")[0];
  events.push({ method: request.method, path, owner: ownerFor(request.headers.authorization), phase: "issued" });
  if (path === "/api/v1/bookmarks/feed") {
    if (holdFeed) await waitHeld("feed");
    if (failFeed) return reply.code(503).send({ error: "Deliberate local feed failure" });
  }
  if ((request.method === "PUT" && path.endsWith("/read")) || (request.method === "POST" && path.endsWith("/feed/feedback"))) {
    if (holdRead) await waitHeld("read");
    if (failRead) return reply.code(503).send({ error: "Deliberate local write failure" });
  }
});
app.addHook("onResponse", async (request, reply) => {
  if (request.url.startsWith("/api/v1")) events.push({ method: request.method, path: request.url.split("?")[0], owner: ownerFor(request.headers.authorization), status: reply.statusCode, phase: "acknowledged" });
});
app.post<{ Body: { email?: string; refresh_token?: string } }>("/auth/v1/token", async request => {
  const key = request.body.email?.split("@")[0] as "a" | "b";
  const id = ids[key] ?? ownerFor(`Bearer ${request.body.refresh_token}`) ?? ids.a;
  return { access_token: token(id), refresh_token: token(id), token_type: "bearer", expires_in: 86400, expires_at: Math.floor(Date.now()/1000)+86400, user: users[id] };
});
app.get("/auth/v1/user", async (request, reply) => { const id = ownerFor(request.headers.authorization); return id ? users[id] : reply.code(401).send({ message: "No fictional session" }); });
app.post("/auth/v1/logout", async (_, reply) => reply.code(204).send());
app.register(async routes => {
  await registerFeedRoutes(routes, services, authenticate, false);
  await registerBookmarkRoutes(routes, services, authenticate);
  await registerPicksRoutes(routes, authenticate, services.picks);
  routes.get("/collections", { preHandler: authenticate }, async request => ({ collections: await services.collection.findByUser(request.userId!) }));
  routes.get("/bookmarks/continue-reading", { preHandler: authenticate }, async request => ({ items: await services.reading.getContinueReading(request.userId!, 3) }));
  routes.get<{ Params: { id: string } }>("/bookmarks/:id/progress", { preHandler: authenticate }, async request => ({ progress: await services.reading.getProgress(request.params.id, request.userId!) }));
  routes.put<{ Params: { id: string }; Body: { percent: number; scrollOffset: number } }>("/bookmarks/:id/progress", { preHandler: authenticate }, async request => services.reading.saveProgress(request.params.id, request.userId!, request.body.percent, request.body.scrollOffset));
  routes.get<{ Params: { id: string } }>("/bookmarks/:id/highlights", { preHandler: authenticate }, async request => ({ highlights: await services.reading.listHighlights(request.params.id, request.userId!) }));
  routes.get<{ Params: { id: string } }>("/bookmarks/:id/comments", { preHandler: authenticate }, async request => (await services.comment.list(request.params.id, request.userId!)) ?? { comments: [], total: 0 });
  routes.get("/profile", { preHandler: authenticate }, async request => services.profile.findById(request.userId!));
}, { prefix: "/api/v1" });
async function seed(next: string) {
  release(); failRead = failFeed = false; mode = next;
  await db.deleteFrom("bookmarks").where("user_id", "in", Object.values(ids)).execute();
  await db.deleteFrom("feed_impressions").where("user_id", "in", Object.values(ids)).execute();
  services.feed.invalidate(ids.a); services.feed.invalidate(ids.b);
  const add = async (user: string, title: string, values: object = {}) => db.insertInto("bookmarks").values({ user_id: user, source_url: `https://example.invalid/${crypto.randomUUID()}`, title, processing_status: "completed", cosmic_brief_summary: "Fictional reading for local feature validation.", ...values }).returningAll().executeTakeFirstOrThrow();
  if (["recovered", "mixed"].includes(next)) {
    const old = new Date(Date.now()-200*86400000);
    const row = await add(ids.a, "Recovered old reading", { created_at: old, updated_at: old });
    await db.insertInto("feed_impressions").values({ user_id: ids.a, item_type: "bookmark", item_id: row.id, served_count: 12 }).execute();
  }
  if (["public", "public-zero"].includes(next)) await add(ids.author, "Public fallback reading", { is_public: true, share_slug: "proofpublic1", user_note: "PRIVATE AUTHOR NOTE" });
  if (["pending", "mixed"].includes(next)) await add(ids.a, "Preparing local reading", { processing_status: "processing" });
  if (["empty", "public"].includes(next)) await add(ids.a, "Already read local save", { read_at: new Date() });
  await add(ids.b, "Account B private reading");
  if (next === "error") failFeed = true;
  events.length = 0;
}
app.get("/proof", async () => ({ mode, ids, held: Object.fromEntries([...held].map(([key, callbacks]) => [key, callbacks.length])), events, bookmarks: await db.selectFrom("bookmarks").select(["id", "user_id", "title", "read_at", "created_at", "is_public", "share_slug"]).where("user_id", "in", Object.values(ids)).execute() }));
app.post<{ Body: { mode?: string; failRead?: boolean; failFeed?: boolean; holdRead?: boolean; holdFeed?: boolean; release?: boolean; privatePublic?: boolean } }>("/proof", async request => {
  if (request.body.mode) await seed(request.body.mode);
  if (request.body.failRead !== undefined) failRead = request.body.failRead;
  if (request.body.failFeed !== undefined) failFeed = request.body.failFeed;
  if (request.body.holdRead !== undefined) holdRead = request.body.holdRead;
  if (request.body.holdFeed !== undefined) holdFeed = request.body.holdFeed;
  if (request.body.release) release();
  if (request.body.privatePublic) await db.updateTable("bookmarks").set({ is_public: false }).where("user_id", "=", ids.author).execute();
  return { mode, failRead, failFeed, holdRead, holdFeed };
});
try {
  for (const [key, id] of Object.entries(ids)) {
    await sql`INSERT INTO auth.users(id,email) VALUES (${id}::uuid, ${key+"@example.invalid"})`.execute(db);
    await db.updateTable("profiles").set({ name: `Proof ${key.toUpperCase()}`, handle: `proof_${key}_reader`, handle_claimed_at: new Date() }).where("id", "=", id).execute();
  }
  await seed("recovered");
  console.log(await app.listen({ port: 3039, host: "127.0.0.1" }));
  await new Promise<void>(resolve => { process.once("SIGTERM", resolve); process.once("SIGINT", resolve); });
} finally {
  release(); await app.close();
  for (const id of Object.values(ids)) await sql`DELETE FROM auth.users WHERE id = ${id}::uuid`.execute(db);
  await closeTestDatabase();
}
