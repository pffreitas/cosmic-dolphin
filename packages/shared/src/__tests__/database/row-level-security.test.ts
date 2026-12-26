import { sql } from "kysely";
import { randomUUID } from "node:crypto";
import { getTestDatabase } from "../../test-utils/database";

const db = getTestDatabase();

// Read and written only by the API, worker and monitor over DATABASE_URL as
// `postgres`. The web and mobile apps use supabase-js for auth alone, so the
// public anon key must not reach these rows through PostgREST.
const SERVER_ONLY_TABLES = [
  "bookmarks",
  "profiles",
  "collections",
  "scraped_url_contents",
  "bookmark_likes",
  "bookmark_processing_runs",
  "bookmark_processing_events",
  "content_chunks",
  "text_chunks",
  "image_chunks",
] as const;

let owner: string;

beforeEach(async () => {
  owner = randomUUID();
  await sql`INSERT INTO auth.users (id, email) VALUES (${owner}::uuid, ${`${owner}@example.invalid`})`.execute(db);
  const collection = randomUUID();
  const bookmark = randomUUID();
  const scraped = randomUUID();
  const textChunk = randomUUID();
  const imageChunk = randomUUID();
  const run = randomUUID();
  await sql`INSERT INTO collections (id, name, user_id) VALUES (${collection}::uuid, 'Private', ${owner}::uuid)`.execute(db);
  await sql`INSERT INTO bookmarks (id, source_url, user_id, collection_id) VALUES (${bookmark}::uuid, 'https://example.invalid/private', ${owner}::uuid, ${collection}::uuid)`.execute(db);
  await sql`INSERT INTO bookmark_likes (user_id, bookmark_id) VALUES (${owner}::uuid, ${bookmark}::uuid)`.execute(db);
  await sql`INSERT INTO scraped_url_contents (id, bookmark_id, title, content) VALUES (${scraped}::uuid, ${bookmark}::uuid, 'Private', 'Private note')`.execute(db);
  await sql`
    INSERT INTO content_chunks (id, scraped_content_id, chunk_type, index, size, start_position, end_position)
    VALUES (${textChunk}::uuid, ${scraped}::uuid, 'text', 0, 12, 0, 12),
           (${imageChunk}::uuid, ${scraped}::uuid, 'image', 1, 1, 12, 13)
  `.execute(db);
  await sql`INSERT INTO text_chunks (chunk_id, content) VALUES (${textChunk}::uuid, 'Private note')`.execute(db);
  await sql`INSERT INTO image_chunks (chunk_id, image_data, mime_type) VALUES (${imageChunk}::uuid, '\\x00'::bytea, 'image/png')`.execute(db);
  await sql`INSERT INTO bookmark_processing_runs (id, bookmark_id, user_id, status, started_at) VALUES (${run}::uuid, ${bookmark}::uuid, ${owner}::uuid, 'completed', now())`.execute(db);
  await sql`INSERT INTO bookmark_processing_events (run_id, kind, name, status, sequence, started_at) VALUES (${run}::uuid, 'run', 'run', 'completed', 0, now())`.execute(db);
});

it("enables row-level security on every public table", async () => {
  const { rows } = await sql<{ relname: string }>`
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
      AND c.relname <> '__test_database_marker'
    ORDER BY 1
  `.execute(db);
  expect(rows.map((row) => row.relname)).toEqual([]);
});

describe.each(["anon", "authenticated"])("the %s role", (role) => {
  it.each(SERVER_ONLY_TABLES)("cannot select from %s, while the API role still can", async (table) => {
    await expect(db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('role', ${role}, true)`.execute(trx);
      await sql`SELECT set_config('request.jwt.claim.sub', ${owner}, true)`.execute(trx);
      return sql`SELECT * FROM ${sql.table(table)}`.execute(trx);
    })).rejects.toThrow(`permission denied for table ${table}`);

    const { rows } = await sql<{ count: string }>`SELECT count(*) FROM ${sql.table(table)}`.execute(db);
    expect(Number(rows[0].count)).toBeGreaterThan(0);
  });
});
