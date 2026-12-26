/**
 * Give a git worktree its own ports, development database and test database, so
 * several worktrees can run and test at the same time. Called by
 * scripts/init-worktree.sh after it copies the env files.
 *
 * Every linked worktree claims a slot. Slot n owns ports 20000 + 10n + 1..6 and
 * its Compose projects. The claim lives in the worktree's own git metadata, which
 * git deletes with the worktree, so slots free themselves.
 *
 * Worktree setup never changes the main checkout: it keeps 3001, its own .env
 * ports and 5433. `bun run db:up` points it at its local database when it is not.
 */
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const HEADER = "# This checkout's own values, written by scripts/configure-worktree.mjs";
const SLOT_FILE = "cosmic-dolphin-slot";
const BASE_PORT = 20000;
const MAIN_WEB_PORT = "3001";
/** The API's own fallback, in apps/api/src/config/environment.ts. */
const MAIN_API_PORT = "3001";
/** Everything `bun test` and the shared Jest setup read, relative to the root. */
const TEST_ENV_FILES = [".env.test", "apps/api/.env.test", "apps/worker/.env.test"];

const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, "rev-parse", "--path-format=absolute", ...args], { encoding: "utf8" }).trim();

export function portsFor(slot) {
  const base = BASE_PORT + slot * 10;
  return { web: base + 1, api: base + 2, worker: base + 3, testDb: base + 4, devDb: base + 5, auth: base + 6 };
}

/** The main checkout's. The last two are the ports the Supabase CLI would use. */
const MAIN_PORTS = { web: Number(MAIN_WEB_PORT), devDb: 54322, auth: 54321 };

/** Not a secret: it signs tokens for a sign-in server that only this machine can reach. */
export const DEV_JWT_SECRET = "cosmic-dolphin-local-development-only";

function apiKey(role) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ iss: "cosmic-dolphin-local", role, iat: 1_700_000_000, exp: 4_000_000_000 })}`;
  return `${body}.${createHmac("sha256", DEV_JWT_SECRET).update(body).digest("base64url")}`;
}

/** What each app needs to use the local database and sign-in. */
export function localBackend({ devDb, auth }) {
  const url = `http://127.0.0.1:${auth}`;
  const anon = apiKey("anon");
  return {
    server: {
      DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${devDb}/postgres`,
      SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: apiKey("service_role"),
    },
    web: { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon },
    mobile: { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_ANON_KEY: anon },
  };
}

/** Setups can start together when several agent threads are launched at once. */
function withLock(path, run) {
  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      mkdirSync(path);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const age = Date.now() - (statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      if (age > 10_000) rmSync(path, { recursive: true, force: true });
      else if (Date.now() > deadline) throw new Error(`Timed out waiting for ${path}`);
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try {
    return run();
  } finally {
    rmSync(path, { recursive: true, force: true });
  }
}

const readSlot = (gitDir) => {
  const path = join(gitDir, SLOT_FILE);
  return existsSync(path) ? Number(readFileSync(path, "utf8")) : undefined;
};

export function claimSlot(gitDir, commonDir) {
  return withLock(join(commonDir, `${SLOT_FILE}.lock`), () => {
    const own = readSlot(gitDir);
    if (own) return own;
    const worktrees = join(commonDir, "worktrees");
    const taken = new Set(readdirSync(worktrees).map((name) => readSlot(join(worktrees, name))));
    let slot = 1;
    while (taken.has(slot)) slot++;
    writeFileSync(join(gitDir, SLOT_FILE), `${slot}\n`);
    return slot;
  });
}

/** Replaces keys rather than adding duplicates, which env parsers resolve differently. */
export function setEnv(text, values) {
  const kept = text.split("\n").filter((line) => {
    const key = line.match(/^\s*(?:export\s+)?(\w+)\s*=/)?.[1];
    return !(key && key in values) && line !== HEADER;
  });
  while (kept.at(-1) === "") kept.pop();
  return [...kept, "", HEADER, ...Object.entries(values).map(([k, v]) => `${k}=${v}`), ""].join("\n");
}

/** Moves URLs that mean "the app on this machine"; hosted URLs stay as they are. */
export function moveLocalUrls(text, portMap) {
  return text.replace(
    /(https?:\/\/(?:localhost|127\.0\.0\.1|10(?:\.\d+){3}|192\.168(?:\.\d+){2})):(\d+)/g,
    (url, origin, port) => (portMap[port] ? `${origin}:${portMap[port]}` : url),
  );
}

/** This checkout's slot (0 for the main one), ports and git directory. A worktree without a slot has none. */
export function identify(root, claim = false) {
  const gitDir = git(root, "--git-dir");
  const commonDir = git(root, "--git-common-dir");
  if (gitDir === commonDir) return { slot: 0, ports: MAIN_PORTS, gitDir, devProject: "cosmic-dolphin-dev" };
  const slot = claim ? claimSlot(gitDir, commonDir) : readSlot(gitDir);
  return slot && { slot, ports: portsFor(slot), gitDir, devProject: `cosmic-dolphin-wt${slot}-dev` };
}

const hasAll = (env, values) => Object.entries(values).every(([key, value]) => env[key] === value);

/** A fresh clone has only the example file. The ports here are the main checkout's. */
function createEnvFiles(root) {
  const path = join(root, ".env");
  if (!existsSync(path) && existsSync(`${path}.example`)) copyFileSync(`${path}.example`, path);
  const env = existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
  const api = `http://localhost:${env.API_PORT || MAIN_API_PORT}`;
  const site = `http://localhost:${MAIN_WEB_PORT}`;
  const create = (name, values) => {
    const file = join(root, name);
    if (existsSync(file) || !existsSync(join(file, ".."))) return;
    writeFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(""));
  };
  create("apps/web/.env.local", {
    NEXT_PUBLIC_BASE_URL: site, NEXT_PUBLIC_REDIRECT_URL: `${site}/auth/callback`, NEXT_PUBLIC_API_URL: `${api}/api/v1`,
  });
  create("apps/mobile/.env", { EXPO_PUBLIC_API_URL: api });
}

/**
 * Makes sure this checkout's apps use its local database, and says which one that
 * is. A checkout that already does is left as it is, with any edits made to it.
 */
export function useLocalBackend(root) {
  const checkout = identify(root);
  if (checkout?.slot !== 0) {
    const file = join(root, ".env");
    const ready = checkout && existsSync(file) && hasAll(parseEnv(readFileSync(file, "utf8")), localBackend(checkout.ports).server);
    if (!ready) configureWorktree(root);
    return identify(root);
  }

  createEnvFiles(root);
  const { server, web, mobile } = localBackend(checkout.ports);
  for (const [name, values] of [[".env", server], [".env.local", server], ["apps/web/.env.local", web], ["apps/mobile/.env", mobile]]) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    if (hasAll(parseEnv(text), values)) continue;
    // These may be the only copy of a hosted project's settings, so keep them.
    const kept = text.replace(/^[ \t]*(?:export\s+)?(\w+)\s*=.*$/gm, (line, key) => (key in values ? `# Before the local database: ${line.trim()}` : line));
    writeFileSync(file, setEnv(kept, values));
  }
  return checkout;
}

/** `browser` is where the worker finds Lightpanda, unless the env file names another copy. */
export function configureWorktree(root, browser) {
  const gitDir = git(root, "--git-dir");
  const commonDir = git(root, "--git-common-dir");
  if (gitDir === commonDir) return null;

  createEnvFiles(root);
  const { slot, ports } = identify(root, true);
  const local = localBackend(ports);
  const composeProject = `cosmic-dolphin-wt${slot}`;
  const rootEnv = join(root, ".env");
  const mainEnv = existsSync(rootEnv) ? parseEnv(readFileSync(rootEnv, "utf8")) : {};
  const mainApiPort = mainEnv.API_PORT || MAIN_API_PORT;
  const browserPath = mainEnv.LIGHTPANDA_BINARY_PATH || browser;
  const portMap = { [mainApiPort]: ports.api, [MAIN_WEB_PORT]: ports.web };

  const edit = (path, values = {}) => {
    const file = join(root, path);
    if (!existsSync(file)) return;
    const moved = moveLocalUrls(readFileSync(file, "utf8"), portMap);
    writeFileSync(file, Object.keys(values).length ? setEnv(moved, values) : moved);
  };

  const backend = {
    API_PORT: ports.api,
    WORKER_PORT: ports.worker,
    FRONTEND_URL: `http://localhost:${ports.web}`,
    ...local.server,
    // The queue is in this worktree's own database, so its worker takes no other
    // checkout's jobs.
    QUEUE_AUTO_START: "true",
    DIGEST_SCHEDULER_ENABLED: "true",
    ...(browserPath && { LIGHTPANDA_BINARY_PATH: browserPath }),
  };
  edit(".env", backend);
  edit(".env.local", backend);
  edit("apps/web/.env.local", { WEB_PORT: ports.web, ...local.web });
  edit("apps/mobile/.env", local.mobile);

  for (const path of TEST_ENV_FILES) {
    writeFileSync(join(root, path), setEnv("", {
      DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${ports.testDb}/postgres`,
      TEST_DB_ALLOWED_PORT: ports.testDb,
      COMPOSE_PROJECT_NAME: composeProject,
      NODE_ENV: "test",
    }).trimStart());
  }
  return { slot, ports, composeProject };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = configureWorktree(resolve(process.argv[2] ?? "."), process.argv[3]);
  if (!result) {
    console.log("Main checkout: ports and test database left unchanged.");
  } else {
    const { slot, ports, composeProject } = result;
    console.log(`Worktree slot ${slot}
  web      http://localhost:${ports.web}
  api      http://localhost:${ports.api}
  worker   http://localhost:${ports.worker}
  dev db   127.0.0.1:${ports.devDb}, sign-in on ${ports.auth} (start with bun run db:up)
  test db  127.0.0.1:${ports.testDb} (Compose project ${composeProject})`);
  }
}
