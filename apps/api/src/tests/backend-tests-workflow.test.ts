/** Workflow contract: read from the files, not an observed GitHub run. */
import { expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const workflow = (name: string) =>
  Bun.YAML.parse(readFileSync(resolve(__dirname, "../../../../.github/workflows", name), "utf8")) as any;
const tests = workflow("backend-tests.yml");

it("reports on every pull request, and tests each one that would deploy the backend", () => {
  expect(tests.on.pull_request).toBeNull();
  const paths = tests.jobs.changes.steps.at(-1).env.BACKEND_PATHS.split("\n");
  expect(paths).toEqual(expect.arrayContaining(workflow("deploy-backend.yml").on.push.paths));
});

it("passes the required gate only when the tests passed or had nothing to test", () => {
  expect(tests.jobs.gate.name).toBe("Backend gate");
  expect(tests.jobs.gate.if).toBe("always()");
  const script = tests.jobs.gate.steps[0].run;
  const passes = (CHANGES: string, BACKEND: string, TESTS: string) =>
    spawnSync("bash", ["-e", "-c", script], { env: { ...process.env, CHANGES, BACKEND, TESTS } }).status === 0;
  expect(passes("success", "true", "success")).toBe(true);
  expect(passes("success", "false", "skipped")).toBe(true);
  for (const result of ["failure", "cancelled", "skipped"]) expect(passes("success", "true", result)).toBe(false);
  expect(passes("failure", "", "skipped")).toBe(false);
});

it("migrates and deploys only after the same tests pass", () => {
  const { jobs } = workflow("deploy-backend.yml");
  expect(jobs["build-and-test"]).toEqual({ uses: "./.github/workflows/backend-tests.yml" });
  expect(jobs["supabase-migrations"].needs).toBe("build-and-test");
  expect(jobs.deploy.needs).toEqual(["build-and-test", "supabase-migrations"]);
});

it("gives pull requests no secrets", () => {
  expect(JSON.stringify(tests)).not.toMatch(/secrets\.|vars\./);
});
