/** Loads `supabase/migrations/` into a local `supabase/postgres` container. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(import.meta.dirname, "..", "supabase", "migrations");

/** Kysely, the tests and the queue connect as `postgres`, which owns nothing here. */
const KINDS = ["TABLES", "SEQUENCES", "FUNCTIONS"];

/**
 * Applies the migrations this database has not had yet, unmodified, and records
 * them in the ledger the Supabase CLI writes. `client` must be connected as
 * `supabase_admin`: `postgres` is not a superuser in this image, so the unguarded
 * `CREATE EXTENSION vector` fails as any other role.
 *
 * Returns the versions applied now, those this checkout does not have, and those
 * whose file changed after it was applied.
 */
export async function applyMigrations(client) {
  const files = readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith(".sql")).sort();
  if (files.length === 0) throw new Error(`No migrations found in ${MIGRATIONS_DIR}`);

  // The path migrations run with in production. `supabase_admin` also searches
  // `auth` here, where an old migration would drop Supabase Auth's own ledger, and
  // Auth then fails to start again.
  await client.query('SET search_path TO "$user", public, extensions');

  // Declared before the migrations run, so every table they create is reachable by
  // `postgres`. Recreating `public` discards the ones the image sets.
  for (const kind of KINDS) {
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT ALL ON ${kind} TO postgres, anon, authenticated, service_role`,
    );
  }
  await client.query("CREATE SCHEMA IF NOT EXISTS supabase_migrations");
  await client.query(`
    CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
      version text PRIMARY KEY,
      statements text[],
      name text
    )
  `);

  const { rows } = await client.query("SELECT version, statements FROM supabase_migrations.schema_migrations");
  const ledger = new Map(rows.map((row) => [row.version, row.statements?.[0]]));
  const result = { applied: [], unknown: [], edited: [] };

  for (const file of files) {
    const version = file.split("_")[0];
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    if (ledger.has(version)) {
      if (ledger.get(version) !== sql) result.edited.push(file);
      ledger.delete(version);
      continue;
    }
    // One transaction per file, and no catch: a half-applied schema produces
    // failures far away from their cause, which is how the previous setup
    // managed to look like a flaky test suite.
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        "INSERT INTO supabase_migrations.schema_migrations (version, name, statements) VALUES ($1, $2, ARRAY[$3]::text[])",
        [version, file, sql],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${file} failed:\n${error.message}`);
    }
    result.applied.push(file);
  }
  result.unknown = [...ledger.keys()];

  // Belt and braces: the default privileges above cover tables created by this
  // connection, but a migration running as a different role or through a SECURITY
  // DEFINER function would slip past them. anon and authenticated keep what the
  // migrations left them, so a REVOKE holds here as in production.
  for (const kind of KINDS) {
    await client.query(`GRANT ALL ON ALL ${kind} IN SCHEMA public TO postgres, service_role`);
  }
  // Production's `postgres` role can use pgmq (spec D-6); the image's does not,
  // and the queue functions run as the caller, so without this every
  // `pgmq.send`/`read` over the pool fails with "permission denied for table".
  await client.query("GRANT USAGE ON SCHEMA pgmq TO postgres");
  await client.query("GRANT ALL ON ALL TABLES IN SCHEMA pgmq TO postgres");
  await client.query("GRANT ALL ON ALL SEQUENCES IN SCHEMA pgmq TO postgres");
  return result;
}
