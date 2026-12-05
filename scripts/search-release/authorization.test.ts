import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  SEARCH_POLICIES,
  SEARCH_EXCEPTION_POLICY_ID,
  loadSearchV2Controls,
} from "../../packages/shared/src/services/search-v2.config";
import {
  qualificationGates,
  registeredException,
  SEARCH_RELEASE_EXCEPTION,
  validateAuthorization,
  type QualifiedAuthorization,
  type SearchReleaseAuthorization,
} from "./authorization";
import {
  validateReceipt,
  validateProvenance,
  validatePublicationProbe,
  type ReadinessReceipt,
} from "./readiness";

// Synthetic test inputs never leave this suite or become release receipts.
const sha = "a".repeat(40),
  repository = "pffreitas/cosmic-dolphin";
const now = Date.parse("2026-12-05T12:00:00Z");
const policy = SEARCH_POLICIES[SEARCH_EXCEPTION_POLICY_ID];
const migrationHash = createHash("sha256")
  .update(
    await readFile(
      new URL(
        "../../supabase/migrations/20261204000000_search_v2.sql",
        import.meta.url,
      ),
    ),
  )
  .digest("hex");
function candidate(): ReadinessReceipt {
  return {
    version: 1,
    sha,
    repository,
    runId: 42,
    generatedAt: new Date(now).toISOString(),
    api: {
      sha,
      deploymentId: "api",
      origins: ["https://one.example", "https://two.example"],
    },
    worker: { sha, deploymentId: "worker" },
    index: {
      migrationHash,
      dirty: 0,
      missing: 3,
      invalid: 0,
      preChangeFinalizers: 0,
    },
    policy: { ...policy },
    keys: { id: "test", replicaRoundTrips: 4 },
    authorization: registeredException(
      SEARCH_RELEASE_EXCEPTION.id,
      sha,
      repository,
      now,
    ),
  };
}
function qualified(): QualifiedAuthorization {
  return {
    kind: "qualified",
    qualification: {
      artifactId: 77,
      sha256: "b".repeat(64),
      gates: Object.fromEntries(qualificationGates.map((gate) => [gate, true])),
      metrics: {
        precision: 0.9,
        recovery: 18,
        abstention: 19,
        grounding: 0.95,
        answered: 18,
      },
    },
  };
}
function githubRecords() {
  return {
    [`/repos/${repository}/actions/artifacts/9`]: {
      name: `search-backend-readiness-${sha}`,
      expired: false,
      workflow_run: { id: 42 },
    },
    [`/repos/${repository}/actions/runs/42`]: {
      head_sha: sha,
      head_branch: "main",
      event: "workflow_dispatch",
      path: ".github/workflows/search-readiness.yml",
      status: "completed",
      conclusion: "success",
    },
    [`/repos/${repository}/pulls/280`]: {
      number: 280,
      merged: true,
      state: "closed",
      merge_commit_sha: sha,
      base: { ref: "main", repo: { full_name: repository } },
      head: { repo: { full_name: repository } },
    },
    [`/repos/${repository}/actions/artifacts/77`]: {
      name: `search-qualification-${sha}`,
      expired: false,
      workflow_run: { id: 43, head_sha: sha },
    },
    [`/repos/${repository}/actions/runs/43`]: {
      head_sha: sha,
      head_branch: "main",
      event: "workflow_dispatch",
      path: ".github/workflows/search-qualification.yml",
      status: "completed",
      conclusion: "success",
    },
  };
}

describe("Registered documented exception", () => {
  it("accepts the registered unqualified receipt with real safety prerequisites and PR280 provenance", async () => {
    const receipt = candidate(),
      records = githubRecords();
    await validateReceipt(receipt, sha, repository, 42, now);
    const requested: string[] = [];
    await validateProvenance(
      receipt,
      9,
      repository,
      sha,
      async (path) => {
        requested.push(path);
        return records[path as keyof typeof records];
      },
      now,
    );
    expect(requested).toEqual([
      `/repos/${repository}/actions/artifacts/9`,
      `/repos/${repository}/actions/runs/42`,
      `/repos/${repository}/pulls/280`,
    ]);
    expect(receipt.authorization.kind).toBe("documented-exception");
    expect(JSON.stringify(receipt.authorization)).toContain(
      '"status":"unqualified"',
    );
    expect(JSON.stringify(receipt.authorization)).not.toContain('"gates"');
    expect(SEARCH_POLICIES["search-policy-v1"].active).toBe(false);
  });

  it("requires explicit policy selection and both independent feature flags", () => {
    const keys = JSON.stringify({
      test: Buffer.alloc(32, 1).toString("base64"),
    });
    const env = {
      SEARCH_V2_ENABLED: "true",
      SEARCH_ASK_V2_ENABLED: "true",
      SEARCH_TOKEN_KEY_ID: "test",
      SEARCH_TOKEN_KEYS: keys,
    };
    expect(
      loadSearchV2Controls({ ...env, SEARCH_V2_ENABLED: "false" }),
    ).toBeUndefined();
    expect(loadSearchV2Controls(env)?.policy.active).toBe(false);
    expect(
      loadSearchV2Controls({
        ...env,
        SEARCH_POLICY_ID: SEARCH_EXCEPTION_POLICY_ID,
      })?.policy,
    ).toEqual(policy);
    expect(
      loadSearchV2Controls({
        ...env,
        SEARCH_POLICY_ID: SEARCH_EXCEPTION_POLICY_ID,
        SEARCH_ASK_V2_ENABLED: "false",
      })?.askEnabled,
    ).toBe(false);
    expect(policy).toMatchObject({
      corpusHash:
        "9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37",
      relatedThreshold: 0.415063554376844,
      askThreshold: 0.415063554376844,
      dimension: 1536,
      normalization: "nfc-lowercase-v1",
    });
  });

  it("rejects missing, unregistered, foreign, expired and forged exception authorization", async () => {
    expect(() => registeredException("other", sha, repository, now)).toThrow(
      "Unregistered",
    );
    expect(() =>
      registeredException(
        SEARCH_RELEASE_EXCEPTION.id,
        sha,
        "foreign/repo",
        now,
      ),
    ).toThrow("foreign");
    expect(() =>
      registeredException(
        SEARCH_RELEASE_EXCEPTION.id,
        sha,
        repository,
        Date.parse(SEARCH_RELEASE_EXCEPTION.expiresAt),
      ),
    ).toThrow("expired");
    expect(() =>
      registeredException(
        SEARCH_RELEASE_EXCEPTION.id,
        sha,
        repository,
        Date.parse(SEARCH_RELEASE_EXCEPTION.validFrom) - 1,
      ),
    ).toThrow("not yet");
    expect(() =>
      registeredException(SEARCH_RELEASE_EXCEPTION.id, "bad", repository, now),
    ).toThrow("commit mismatch");
    const invalid: unknown[] = [
      undefined,
      { kind: "other" },
      { ...candidate().authorization, mergedSha: "b".repeat(40) },
      {
        kind: "documented-exception",
        mergedSha: sha,
        registration: { ...SEARCH_RELEASE_EXCEPTION, pullRequest: 281 },
      },
      {
        ...candidate().authorization,
        qualification: qualified().qualification,
      },
      {
        kind: "documented-exception",
        mergedSha: sha,
        registration: {
          ...SEARCH_RELEASE_EXCEPTION,
          qualification: { status: "qualified" },
        },
      },
    ];
    for (const authorization of invalid)
      await expect(
        validateReceipt(
          {
            ...candidate(),
            authorization: authorization as SearchReleaseAuthorization,
          },
          sha,
          repository,
          42,
          now,
        ),
      ).rejects.toThrow();
  });

  it.each([
    ["sha", { merge_commit_sha: "b".repeat(40) }],
    ["PR", { number: 281 }],
    ["unmerged", { merged: false }],
    ["branch", { base: { ref: "other", repo: { full_name: repository } } }],
    ["repository", { head: { repo: { full_name: "foreign/repo" } } }],
  ])("rejects wrong GitHub merge %s", async (_name, patch) => {
    const records = githubRecords();
    Object.assign(records[`/repos/${repository}/pulls/280`], patch);
    await expect(
      validateProvenance(
        candidate(),
        9,
        repository,
        sha,
        async (path) => records[path as keyof typeof records],
        now,
      ),
    ).rejects.toThrow("actual merged");
  });

  it.each([
    "expiredArtifact",
    "wrongProducerSha",
    "foreignBranch",
    "failedWorkflow",
    "untrustedWorkflow",
  ])(
    "retains trusted artifact and main workflow checks for %s",
    async (name) => {
      const records = githubRecords();
      const artifact = records[`/repos/${repository}/actions/artifacts/9`],
        run = records[`/repos/${repository}/actions/runs/42`];
      if (name === "expiredArtifact") artifact.expired = true;
      if (name === "wrongProducerSha") run.head_sha = "b".repeat(40);
      if (name === "foreignBranch") run.head_branch = "feature";
      if (name === "failedWorkflow") run.conclusion = "failure";
      if (name === "untrustedWorkflow")
        run.path = ".github/workflows/other.yml";
      await expect(
        validateProvenance(
          candidate(),
          9,
          repository,
          sha,
          async (path) => records[path as keyof typeof records],
          now,
        ),
      ).rejects.toThrow();
    },
  );

  it.each(["dirty", "invalid", "preChangeFinalizers"])(
    "keeps backend %s safety closed",
    async (field) => {
      const receipt = candidate();
      receipt.index[field as "dirty" | "invalid" | "preChangeFinalizers"] = 1;
      await expect(
        validateReceipt(receipt, sha, repository, 42, now),
      ).rejects.toThrow("not ready");
    },
  );
  it("keeps image, migration, model, key and replica safety closed", async () => {
    const failures = [
      {
        ...candidate(),
        worker: { sha: "b".repeat(40), deploymentId: "worker" },
      },
      {
        ...candidate(),
        index: { ...candidate().index, migrationHash: "b".repeat(64) },
      },
      { ...candidate(), policy: { ...policy, ragModel: "other" } },
      { ...candidate(), keys: { id: "test", replicaRoundTrips: 3 } },
      {
        ...candidate(),
        api: {
          ...candidate().api,
          origins: ["https://one.example", "https://one.example"],
        },
      },
    ];
    for (const receipt of failures)
      await expect(
        validateReceipt(receipt, sha, repository, 42, now),
      ).rejects.toThrow();
  });
});

describe("Normal qualified authorization stays required", () => {
  it("accepts qualified authorization and its trusted qualification artifact provenance", async () => {
    const authorization = qualified();
    validateAuthorization(
      authorization,
      SEARCH_POLICIES["search-policy-v1"],
      sha,
      repository,
      now,
    );
    const records = githubRecords();
    await validateProvenance(
      { ...candidate(), authorization },
      9,
      repository,
      sha,
      async (path) => records[path as keyof typeof records],
      now,
    );
    records[`/repos/${repository}/actions/artifacts/77`].expired = true;
    await expect(
      validateProvenance(
        { ...candidate(), authorization },
        9,
        repository,
        sha,
        async (path) => records[path as keyof typeof records],
        now,
      ),
    ).rejects.toThrow("Qualification artifact");
  });
  it.each([...qualificationGates])(
    "still rejects missing normal %s qualification",
    (gate) => {
      const authorization = qualified();
      authorization.qualification.gates[gate] = false;
      expect(() =>
        validateAuthorization(
          authorization,
          SEARCH_POLICIES["search-policy-v1"],
          sha,
          repository,
          now,
        ),
      ).toThrow("gate is open");
    },
  );
  it("keeps failed recovery, absent metrics and exception policy out of the normal path", () => {
    const authorization = qualified();
    authorization.qualification.metrics.recovery = 14;
    expect(() =>
      validateAuthorization(
        authorization,
        SEARCH_POLICIES["search-policy-v1"],
        sha,
        repository,
        now,
      ),
    ).toThrow("targets");
    authorization.qualification.metrics =
      {} as QualifiedAuthorization["qualification"]["metrics"];
    expect(() =>
      validateAuthorization(
        authorization,
        SEARCH_POLICIES["search-policy-v1"],
        sha,
        repository,
        now,
      ),
    ).toThrow("targets");
    expect(() =>
      validateAuthorization(qualified(), policy, sha, repository, now),
    ).toThrow("requires documented");
  });
});

it("fresh publication re-probes every configured replica with authenticated capabilities", async () => {
  const receipt = candidate(),
    env = {
      SEARCH_READINESS_API_ORIGINS: JSON.stringify(receipt.api.origins),
      SEARCH_READINESS_ACCESS_TOKEN: "unit-test-token",
    };
  const requests: string[] = [];
  let wrongSha = false,
    ask = "ready";
  const request = (async (url: string | URL, init: RequestInit) => {
    const path = String(url);
    requests.push(path);
    if (path.endsWith("/health"))
      return Response.json({
        status: "ok",
        buildSha: wrongSha && path.includes("two") ? "b".repeat(40) : sha,
      });
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer unit-test-token",
    );
    expect(init.cache).toBe("no-store");
    return Response.json({
      version: 2,
      find: "limited",
      ask,
      policyVersion: policy.id,
      indexVersion: 1,
    });
  }) as typeof fetch;
  await validatePublicationProbe(receipt, env, request);
  expect(requests).toEqual(
    receipt.api.origins.flatMap((origin) => [
      `${origin}/health`,
      `${origin}/api/v1/search/v2/capabilities`,
    ]),
  );
  wrongSha = true;
  await expect(validatePublicationProbe(receipt, env, request)).rejects.toThrow(
    "not the candidate",
  );
  wrongSha = false;
  ask = "unavailable";
  await expect(validatePublicationProbe(receipt, env, request)).rejects.toThrow(
    "not enabled",
  );
  await expect(
    validatePublicationProbe(
      receipt,
      { ...env, SEARCH_READINESS_ACCESS_TOKEN: "" },
      request,
    ),
  ).rejects.toThrow("authenticated");
  await expect(
    validatePublicationProbe(
      receipt,
      { ...env, SEARCH_READINESS_API_ORIGINS: '["https://one.example"]' },
      request,
    ),
  ).rejects.toThrow("allowlist");
});
