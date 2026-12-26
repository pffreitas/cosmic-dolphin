import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { backendPaths, requiredBackend, waitForBackend } from "../wait-for-backend.mjs";

const WORKFLOW = ".github/workflows/deploy-backend.yml";
const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.test", ...args], { encoding: "utf8", stdio: "pipe" }).trim();

/** A repository whose backend deploys on `apps/api/**` and `bun.lock`. */
function repository(t) {
  const base = mkdtempSync(join(tmpdir(), "wait-for-backend-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "main");
  mkdirSync(root);
  git(root, "init", "--quiet", "--initial-branch=main");
  const commit = (file, text = file) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
    git(root, "add", ".");
    git(root, "commit", "--quiet", "-m", file);
    return git(root, "rev-parse", "HEAD");
  };
  commit(WORKFLOW, 'on:\n  push:\n    branches: [main]\n    paths:\n      - "apps/api/**"\n      - "bun.lock"\n  workflow_dispatch:\n');
  return { base, root, commit };
}

/** An API that gives each answer in turn, then repeats the last. */
async function api(t, ...answers) {
  let calls = 0;
  const server = createServer((_, response) => {
    const { code = 200, ...body } = answers[Math.min(calls++, answers.length - 1)];
    response.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${server.address().port}/api/v1`, calls: () => calls };
}
const live = (buildSha) => ({ status: "ok", buildSha });
const quick = { timeout: 300, interval: 10, log: () => {} };

test("reads every path that the real backend workflow deploys on", () => {
  const paths = backendPaths(readFileSync(join(import.meta.dirname, "../..", WORKFLOW), "utf8"));
  for (const path of ["apps/api/**", "packages/shared/**", "supabase/migrations/**", "bun.lock", WORKFLOW]) assert.ok(paths.includes(path), path);
  assert.throws(() => backendPaths("on:\n  push:\n    branches: [main]\n"), /no push paths/);
});

test("a web-only push passes at once on the backend that is already live", async (t) => {
  const { root, commit } = repository(t);
  const backend = commit("apps/api/src/index.ts");
  commit("apps/web/page.tsx");
  const server = await api(t, live(backend));
  assert.equal(await waitForBackend(root, server.url, quick), backend);
  assert.equal(server.calls(), 1);
});

test("a push that changes the backend waits for its deploy", async (t) => {
  const { root, commit } = repository(t);
  const before = commit("apps/api/src/index.ts");
  const after = commit("bun.lock");
  const server = await api(t, live(before), { code: 503, status: "down" }, live(after));
  assert.equal(await waitForBackend(root, server.url, quick), after);
  assert.equal(server.calls(), 3);
});

test("a later backend than this checkout knows is accepted", async (t) => {
  const { base, root, commit } = repository(t);
  commit("apps/api/src/index.ts");
  const checkout = join(base, "checkout");
  git(base, "clone", "--quiet", root, checkout);
  const later = commit("apps/api/src/later.ts");
  const server = await api(t, live(later));
  assert.equal(await waitForBackend(checkout, server.url, quick), later);
});

test("gives up when the live API stays old, unhealthy or unidentified", async (t) => {
  const { root, commit } = repository(t);
  const before = commit("apps/api/src/index.ts");
  const after = commit("apps/api/src/index.ts", "changed");
  for (const answer of [live(before), live("unknown"), live("f".repeat(40)), { code: 500, status: "ok", buildSha: after }, { status: "down", buildSha: after }]) {
    const server = await api(t, answer);
    await assert.rejects(waitForBackend(root, server.url, quick), new RegExp(`never included backend commit ${after}`));
  }
});

test("refuses a shallow checkout, whose history would hide the backend commit", (t) => {
  const { base, root, commit } = repository(t);
  commit("apps/api/src/index.ts");
  commit("apps/web/page.tsx");
  git(base, "clone", "--quiet", "--depth", "1", `file://${root}`, join(base, "shallow"));
  assert.throws(() => requiredBackend(join(base, "shallow")), /fetch-depth 0/);
});
