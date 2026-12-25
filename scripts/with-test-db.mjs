/**
 * Run a command against this checkout's disposable test database.
 *
 *   node scripts/with-test-db.mjs <command> [...args]
 *
 * `bun run` loads the root `.env`, whose DATABASE_URL is a hosted project, so the
 * inherited value is always replaced: with `.env.test` when there is one (worktree
 * setup writes it), otherwise with the default container on 5433.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const root = join(import.meta.dirname, "..");
const file = join(root, ".env.test");
const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error("Usage: node scripts/with-test-db.mjs <command> [...args]");

const { status, error } = spawnSync(command, args, {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:5433/postgres",
    TEST_DB_ALLOWED_PORT: "5433",
    COMPOSE_PROJECT_NAME: "cosmic-dolphin",
    ...(existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {}),
    NODE_ENV: "test",
  },
});
if (error) throw error;
process.exit(status ?? 1);
