/**
 * `next dev` on this checkout's port: WEB_PORT from `.env.local` (worktree setup
 * writes it), otherwise 3001. Next picks its port before it loads env files, and
 * `bun run` does not pass them to the script's shell, so read the file here.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const file = join(import.meta.dirname, "..", ".env.local");
const local = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
const port = process.env.WEB_PORT || local.WEB_PORT || "3001";

process.argv.splice(2, Infinity, "dev", "--port", port, ...process.argv.slice(2));
await import("next/dist/bin/next");
