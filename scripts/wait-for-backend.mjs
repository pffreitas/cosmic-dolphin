#!/usr/bin/env node
/**
 * Holds a web deploy until the live API can serve it.
 *
 * A push that changes both sides starts both deploys at once, and the web one
 * is faster. This waits until the live API is healthy and was built from the
 * last commit here that redeploys the backend, or from a later one. A push that
 * leaves the backend alone passes at once.
 *
 * Needs full git history. NEXT_PUBLIC_API_URL names the API to ask.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const WORKFLOW = ".github/workflows/deploy-backend.yml";
/** A backend deploy takes about 15 minutes, and may queue behind another. */
const TIMEOUT_MS = 45 * 60_000;
const INTERVAL_MS = 15_000;

const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();

/** The paths whose changes redeploy the backend, from the workflow that does it. */
export function backendPaths(workflow) {
  const block = workflow.match(/^ {4}paths:\n((?: {6}- .+\n)+)/m)?.[1] ?? "";
  const paths = [...block.matchAll(/^ {6}- ["']?(.+?)["']?$/gm)].map(([, path]) => path);
  if (!paths.length) throw new Error(`${WORKFLOW} lists no push paths`);
  return paths;
}

/** The last commit at or before HEAD that redeploys the backend. */
export function requiredBackend(root) {
  if (git(root, "rev-parse", "--is-shallow-repository") === "true") throw new Error("Needs full git history: check out with fetch-depth 0");
  const paths = backendPaths(readFileSync(join(root, WORKFLOW), "utf8")).map((path) => `:(glob)${path}`);
  const sha = git(root, "log", "-1", "--format=%H", "HEAD", "--", ...paths);
  if (!sha) throw new Error("No commit here deploys the backend");
  return sha;
}

/** Whether the commit `live` was built from has everything in `required`. */
export function includes(root, live, required) {
  if (!/^[0-9a-f]{40}$/.test(live)) return false;
  const known = () => spawnSync("git", ["-C", root, "cat-file", "-e", `${live}^{commit}`]).status === 0;
  // A later push may have deployed since this checkout.
  if (!known()) spawnSync("git", ["-C", root, "fetch", "--quiet", "origin", "main"]);
  return known() && spawnSync("git", ["-C", root, "merge-base", "--is-ancestor", required, live]).status === 0;
}

async function liveBuild(url) {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const { status, buildSha } = await response.json();
    return response.ok && status === "ok" ? { sha: String(buildSha) } : { problem: `answered ${response.status}, status ${status}` };
  } catch (error) {
    return { problem: error.message };
  }
}

export async function waitForBackend(root, apiUrl, { timeout = TIMEOUT_MS, interval = INTERVAL_MS, log = console.log } = {}) {
  const required = requiredBackend(root);
  const health = new URL("/health", apiUrl);
  const deadline = Date.now() + timeout;
  let last;
  for (;;) {
    const { sha, problem } = await liveBuild(health);
    if (sha && includes(root, sha, required)) {
      log(`The live API runs ${sha}, which includes backend commit ${required}.`);
      return sha;
    }
    const state = problem ? `The live API is not healthy: ${problem}` : `The live API runs ${sha}`;
    if (state !== last) log(`${state}. Waiting for backend commit ${required}.`);
    last = state;
    if (Date.now() + interval > deadline) throw new Error(`${state}. It never included backend commit ${required}. Check the Deploy Backend run for that commit, then rerun this job.`);
    await sleep(interval);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (!process.env.NEXT_PUBLIC_API_URL) throw new Error("NEXT_PUBLIC_API_URL is not set");
    await waitForBackend(fileURLToPath(new URL("..", import.meta.url)), process.env.NEXT_PUBLIC_API_URL);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
