/** Workflow contract: read from the files, not an observed GitHub run. */
import { expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const workflow = (name: string) =>
  Bun.YAML.parse(readFileSync(resolve(__dirname, "../../../../.github/workflows", name), "utf8")) as any;

it("tests every pull request that would deploy the backend", () => {
  expect(workflow("backend-tests.yml").on.pull_request.paths).toEqual(
    expect.arrayContaining(workflow("deploy-backend.yml").on.push.paths),
  );
});

it("migrates and deploys only after the same tests pass", () => {
  const { jobs } = workflow("deploy-backend.yml");
  expect(jobs["build-and-test"]).toEqual({ uses: "./.github/workflows/backend-tests.yml" });
  expect(jobs["supabase-migrations"].needs).toBe("build-and-test");
  expect(jobs.deploy.needs).toEqual(["build-and-test", "supabase-migrations"]);
});

it("gives pull requests no secrets", () => {
  expect(JSON.stringify(workflow("backend-tests.yml"))).not.toMatch(/secrets\.|vars\./);
});
