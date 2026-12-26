/**
 * This checkout's own development database and sign-in, in local containers. No
 * Supabase account, project or key is used.
 *
 *   bun run db:up       start them, apply new migrations, add the sample account
 *   bun run db:down     stop them and keep the data (`--delete` discards it)
 *   bun run db:reset    discard the data and start again
 *   bun run db:migrate  apply new migrations
 *
 * `db:up` also points the env files of the API, worker, web and mobile apps here.
 * Tests use another container, because they truncate every table: see
 * scripts/db-test-reset.mjs.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { applyMigrations } from "./apply-migrations.mjs";
import { DEV_JWT_SECRET, identify, localBackend, useLocalBackend } from "./configure-worktree.mjs";
import { library, READER } from "./fixtures/sample-api.mjs";

const ROOT = join(import.meta.dirname, "..");
const ACCOUNT = { email: READER.email, password: "cosmic-dolphin" };

const [command, ...flags] = process.argv.slice(2);
if (!["up", "down", "reset", "migrate"].includes(command)) {
  throw new Error("Usage: node scripts/local-db.mjs up | down [--delete] | reset | migrate");
}
// Only starting the database changes env files.
const checkout = ["up", "reset"].includes(command) ? useLocalBackend(ROOT) : identify(ROOT);
if (!checkout) throw new Error("This worktree has no development database yet. Run: bun run db:up");
const { ports, devProject } = checkout;

function compose(...args) {
  const { status, error } = spawnSync(
    "docker",
    ["compose", "-p", devProject, "-f", join(ROOT, "docker-compose.dev.yml"), ...args],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DEV_DB_PORT: String(ports.devDb),
        DEV_AUTH_PORT: String(ports.auth),
        DEV_WEB_PORT: String(ports.web),
        DEV_JWT_SECRET,
      },
    },
  );
  if (error) throw new Error(`Could not run docker: ${error.message}`);
  if (status) process.exit(status);
}

async function connect() {
  const client = new Client({
    connectionString: `postgres://supabase_admin:postgres@127.0.0.1:${ports.devDb}/postgres`,
  });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(`Could not connect to the development database. Start it with: bun run db:up\n\n${error.message}`);
  }
  return client;
}

/**
 * Slots are reused, so the volume here may belong to a worktree that was removed.
 * The id in this checkout's git directory goes when the worktree does.
 */
async function belongsToAnother(client) {
  const path = join(checkout.gitDir, "cosmic-dolphin-dev-db");
  if (!existsSync(path)) writeFileSync(path, crypto.randomUUID());
  const id = readFileSync(path, "utf8").trim();
  const { rows: [{ owner, used }] } = await client.query(
    `SELECT shobj_description(oid, 'pg_database') AS owner,
            to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS used
     FROM pg_database WHERE datname = 'postgres'`,
  );
  if (owner === id) return false;
  if (used) return true;
  await client.query(`COMMENT ON DATABASE postgres IS ${client.escapeLiteral(id)}`);
  return false;
}

async function migrate(client) {
  const { applied, unknown, edited } = await applyMigrations(client);
  console.log(applied.length ? `Applied ${applied.length} migrations.` : "No new migrations.");
  const list = [
    ...unknown.map((version) => `${version} is not in this checkout`),
    ...edited.map((file) => `${file} changed after it was applied`),
  ];
  if (list.length) {
    console.warn(`\nThis database does not match the migrations here:\n  ${list.join("\n  ")}\nRun bun run db:reset to rebuild it. That discards its data.`);
  }
}

/** The sample account, with the made-up reading list that `sample:api` shows. */
async function seed(client) {
  const { rowCount } = await client.query("SELECT 1 FROM auth.users WHERE email = $1", [ACCOUNT.email]);
  if (rowCount) return;

  // Through the sign-in server, as the apps do, so the account is a real one.
  const { server } = localBackend(ports);
  const response = await fetch(`${server.SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: server.SUPABASE_ANON_KEY },
    body: JSON.stringify({ ...ACCOUNT, data: { full_name: READER.name } }),
  });
  if (!response.ok) throw new Error(`Could not create the sample account: ${response.status} ${await response.text()}`);
  const userId = (await response.json()).user.id;

  const { topics, saves, content } = library();
  const ids = new Map([...topics.map((t) => t.id), ...saves.map((s) => s.bookmark.id)].map((id) => [id, crypto.randomUUID()]));
  const insert = (table, row) => {
    const keys = Object.keys(row);
    return client.query(
      `INSERT INTO public.${table} (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
      Object.values(row),
    );
  };

  await client.query("BEGIN");
  try {
    // Claimed, or the app opens on the "Pick your handle" dialog.
    await client.query("UPDATE public.profiles SET handle = $1, handle_claimed_at = now() WHERE id = $2", [READER.handle, userId]);
    for (const topic of topics) {
      await insert("collections", { id: ids.get(topic.id), user_id: userId, name: topic.name, parent_id: ids.get(topic.parentId) });
    }
    for (const { bookmark: b } of saves) {
      // Other people's saves need accounts, and one in progress has no job to finish it.
      if (b.userId !== READER.id || b.processingStatus === "processing") continue;
      const id = ids.get(b.id);
      await insert("bookmarks", {
        id, user_id: userId, source_url: b.sourceUrl, title: b.title, collection_id: ids.get(b.collectionId),
        filing_source: "user", is_archived: b.isArchived, is_private_link: b.isPrivateLink, read_at: b.readAt,
        cosmic_summary: b.cosmicSummary, cosmic_brief_summary: b.cosmicBriefSummary, cosmic_tags: b.cosmicTags,
        cosmic_key_points: JSON.stringify(b.cosmicKeyPoints), metadata: JSON.stringify({ ...b.metadata, openGraph: { ...b.metadata.openGraph, image: undefined } }),
        processing_status: b.processingStatus, processing_failure_code: b.processingFailureCode,
        processing_started_at: b.processingStartedAt, processing_completed_at: b.processingCompletedAt,
        created_at: b.createdAt, updated_at: b.updatedAt,
      });
      const article = content[b.id];
      if (article) {
        const tag = { heading: "h2", quote: "blockquote", list_item: "li", paragraph: "p" };
        await insert("scraped_url_contents", {
          bookmark_id: id, title: b.title,
          content: article.blocks.map(({ kind, text }) => `<${tag[kind]}>${text}</${tag[kind]}>`).join("\n"),
        });
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    // Without the account, the next `db:up` tries again.
    await client.query("DELETE FROM auth.users WHERE id = $1", [userId]);
    throw error;
  }
}

async function up() {
  compose("up", "-d", "--wait");
  let client = await connect();
  if (await belongsToAnother(client)) {
    console.log("This database was left by a worktree that no longer exists. Starting with a new one.");
    await client.end();
    compose("down", "-v");
    compose("up", "-d", "--wait");
    client = await connect();
    await belongsToAnother(client);
  }
  try {
    await migrate(client);
    await seed(client);
  } finally {
    await client.end();
  }
  console.log(`
Development database ready
  database  127.0.0.1:${ports.devDb}
  sign-in   http://127.0.0.1:${ports.auth}
  account   ${ACCOUNT.email} / ${ACCOUNT.password}

Restart apps that were already running. Stop the database with bun run db:down.`);
}

if (command === "down") {
  compose("down", ...(flags.includes("--delete") ? ["-v"] : []));
} else if (command === "reset") {
  compose("down", "-v");
  await up();
} else if (command === "migrate") {
  const client = await connect();
  try {
    await migrate(client);
  } finally {
    await client.end();
  }
} else {
  await up();
}
