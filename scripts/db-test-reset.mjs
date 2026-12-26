/**
 * Rebuild the local test database from `supabase/migrations/`.
 *
 * This replaces `supabase link && supabase db push` against a hosted project.
 * The container in `docker-compose.test.yml` runs the same `supabase/postgres`
 * image Supabase does, so every migration applies unmodified — including the
 * ones that need pgroonga, pgvector, the `auth` schema or the `authenticated`
 * role. Nothing here shims the platform; it only loads the schema.
 *
 *   bun run db:test:up && bun run db:test:reset
 *
 * The development database is separate: see scripts/local-db.mjs.
 */
import { Client } from "pg";
import { applyMigrations } from "./apply-migrations.mjs";

/** 5433, or the port worktree setup assigned. */
const TEST_PORT = process.env.TEST_DB_ALLOWED_PORT || "5433";

const ADMIN_URL =
  process.env.TEST_DB_ADMIN_URL ??
  `postgres://supabase_admin:postgres@127.0.0.1:${TEST_PORT}/postgres`;

/**
 * The sentinel `packages/shared/src/test-utils/database.ts` looks for before it
 * will TRUNCATE anything. A database without this table is not a test database.
 */
const MARKER_TABLE = "__test_database_marker";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * This script drops `public`, so its target must be the exact local container
 * (or an explicitly opted-in disposable database in CI). A localhost tunnel to
 * a real project must not silently pass a loopback-only check.
 */
function assertTestTarget(url) {
  if (process.env.TEST_DB_ALLOW_NONLOCAL === "1") return;

  const target = new URL(url);
  if (
    LOOPBACK.has(target.hostname) &&
    target.port === TEST_PORT &&
    target.pathname === "/postgres" &&
    target.username === "supabase_admin"
  ) return;

  throw new Error(
    `Refusing to reset a database at ${target.host}${target.pathname}: ` +
      `this drops the public schema. Expected the local test container on ` +
      `port ${TEST_PORT}, database postgres, user supabase_admin. Set ` +
      `TEST_DB_ALLOW_NONLOCAL=1 only for a disposable database in CI.`,
  );
}

async function main() {
  assertTestTarget(ADMIN_URL);

  const client = new Client({ connectionString: ADMIN_URL });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Could not connect to the test database at ${new URL(ADMIN_URL).host}.\n` +
        `Start it with: bun run db:test:up\n\n${error.message}`,
    );
  }

  try {
    // Only `public`. `auth`, `pgmq`, `extensions` and `vault` belong to the
    // image, and dropping `auth` would take `auth.uid()` and `auth.users` with
    // it — the very things that make the migrations apply as written.
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
    await client.query(
      "GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role",
    );
    await client.query("GRANT ALL ON SCHEMA public TO postgres, supabase_admin");

    await client.query("DROP TABLE IF EXISTS supabase_migrations.schema_migrations");
    const { applied } = await applyMigrations(client);

    await client.query(
      `CREATE TABLE ${MARKER_TABLE} (
         created_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    await client.query(`INSERT INTO ${MARKER_TABLE} DEFAULT VALUES`);

    console.log(`Applied ${applied.length} migrations to ${new URL(ADMIN_URL).host}.`);
  } finally {
    await client.end();
  }
}

await main();
