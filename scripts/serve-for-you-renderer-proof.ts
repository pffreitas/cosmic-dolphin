/** Task-exclusive disposable SQL fixture. Run each client serially; SIGTERM cleans up. */
import Fastify from "fastify";
import { sql } from "kysely";
import { createClient } from "@supabase/supabase-js";
import { createServiceContainer } from "@cosmic-dolphin/shared";
import { getTestDatabase, closeTestDatabase } from "@cosmic-dolphin/shared/dist/test-utils/database";
import { registerFeedRoutes } from "../apps/api/src/routes/feed";
import { registerBookmarkRoutes } from "../apps/api/src/routes/bookmarks";
import { registerPicksRoutes } from "../apps/api/src/routes/picks";
const db = getTestDatabase();
const owner = crypto.randomUUID();
const app = Fastify();
await sql`INSERT INTO auth.users(id,email) VALUES (${owner}::uuid, ${owner + "@example.invalid"})`.execute(db);
try {
  const old = new Date(Date.now() - 200 * 86400000);
  const bookmark = await db.insertInto("bookmarks").values({ user_id: owner, source_url: "https://recovered.example/renderer", title: "Recovered renderer reading", processing_status: "completed", created_at: old, updated_at: old }).returningAll().executeTakeFirstOrThrow();
  await db.insertInto("feed_impressions").values({ user_id: owner, item_type: "bookmark", item_id: bookmark.id, served_count: 12 }).execute();
  const services = createServiceContainer(createClient("http://127.0.0.1:54321", "fictional-local-key"), db, "test");
  const authenticate = async (request: { userId?: string }) => { request.userId = owner; };
  await app.register(async routes => {
    await registerFeedRoutes(routes, services, authenticate, false);
    await registerBookmarkRoutes(routes, services, authenticate);
    await registerPicksRoutes(routes, authenticate, services.picks);
    // Existing ancillary service calls use the same fictional-auth route adapter.
    routes.get("/collections", async () => ({ collections: await services.collection.findByUser(owner) }));
    routes.get("/bookmarks/continue-reading", async () => ({ items: await services.reading.getContinueReading(owner, 5) }));
    routes.get<{ Params: { id: string } }>("/bookmarks/:id/progress", async request => ({ progress: await services.reading.getProgress(request.params.id, owner) }));
    routes.get<{ Params: { id: string } }>("/bookmarks/:id/highlights", async request => ({ highlights: await services.reading.listHighlights(request.params.id, owner) }));
  }, { prefix: "/api/v1" });
  app.get("/proof", async () => db.selectFrom("bookmarks").select(["read_at", "created_at"]).where("id", "=", bookmark.id).executeTakeFirstOrThrow());
  const address = await app.listen({ port: 0, host: "127.0.0.1" });
  await Bun.write(process.argv[2], JSON.stringify({ address, owner, bookmarkId: bookmark.id }));
  console.log("Disposable renderer fixture listening; seeded age=200 days, served_count=12.");
  await new Promise<void>(resolve => { process.once("SIGTERM", resolve); process.once("SIGINT", resolve); });
} finally {
  await app.close();
  await sql`DELETE FROM auth.users WHERE id = ${owner}::uuid`.execute(db);
  await closeTestDatabase();
}
