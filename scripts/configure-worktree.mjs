/**
 * Give a git worktree its own ports and test database, so several worktrees can
 * run and test at the same time. Called by scripts/init-worktree.sh after it
 * copies the env files.
 *
 * Every linked worktree claims a slot. Slot n owns ports 20000 + 10n + 1..4 and
 * one Compose project. The claim lives in the worktree's own git metadata, which
 * git deletes with the worktree, so slots free themselves.
 *
 * The main checkout is never changed: it keeps 3001, its own .env ports and 5433.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const HEADER = "# This worktree's own values, written by scripts/configure-worktree.mjs";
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
  return { web: base + 1, api: base + 2, worker: base + 3, testDb: base + 4 };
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

/** `browser` is where the worker finds Lightpanda, unless the env file names another copy. */
export function configureWorktree(root, browser) {
  const gitDir = git(root, "--git-dir");
  const commonDir = git(root, "--git-common-dir");
  if (gitDir === commonDir) return null;

  const slot = claimSlot(gitDir, commonDir);
  const ports = portsFor(slot);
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
    // Every checkout shares one hosted queue, so a worker here would take jobs
    // from the others and run them with this branch's code.
    QUEUE_AUTO_START: "false",
    DIGEST_SCHEDULER_ENABLED: "false",
    ...(browserPath && { LIGHTPANDA_BINARY_PATH: browserPath }),
  };
  edit(".env", backend);
  edit(".env.local", backend);
  edit("apps/web/.env.local", { WEB_PORT: ports.web });
  edit("apps/mobile/.env");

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
  worker   http://localhost:${ports.worker} (queue and digest scheduler off)
  test db  127.0.0.1:${ports.testDb} (Compose project ${composeProject})`);
  }
}
