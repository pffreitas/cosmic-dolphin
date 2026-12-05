import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { SEARCH_POLICIES } from "../../packages/shared/src/services/search-v2.config";

export interface ReadinessReceipt {
  version: 1;
  sha: string;
  generatedAt: string;
  repository: string;
  runId: number;
  api: { deploymentId: string; sha: string; origins: string[] };
  worker: { deploymentId: string; sha: string };
  index: {
    migrationHash: string;
    dirty: number;
    missing: number;
    invalid: number;
    preChangeFinalizers: number;
  };
  policy: {
    id: string;
    corpusHash: string;
    embeddingModel: string;
    ragModel: string;
    dimension: number;
    normalization: string;
    relatedThreshold: number;
    askThreshold: number;
  };
  keys: { id: string; replicaRoundTrips: number };
  qualification: {
    artifactId: number;
    sha256: string;
    gates: Record<string, boolean>;
    metrics: {
      precision: number;
      recovery: number;
      abstention: number;
      grounding: number;
      answered: number;
    };
  };
}
export const qualificationGates = [
  "independentHeldout",
  "humanGrounding",
  "ownerAndEvidence",
  "linuxCapacity",
  "physicalIosProxy",
  "physicalAndroidProxy",
  "spokenAccessibility",
  "readerReturn",
  "legacyInstalledApi",
  "newClientOldApi",
  "mixedRollout",
  "v2Rollback",
] as const;
function requireCondition(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message);
}
export async function validateReceipt(
  receipt: ReadinessReceipt,
  sha: string,
  repository: string,
  runId: number,
  now = Date.now(),
) {
  requireCondition(
    /^[0-9a-f]{40}$/.test(sha) && receipt.version === 1 && receipt.sha === sha,
    "Readiness commit mismatch",
  );
  requireCondition(
    receipt.repository === repository && receipt.runId === runId,
    "Readiness provenance mismatch",
  );
  const age = now - Date.parse(receipt.generatedAt);
  requireCondition(
    Number.isFinite(age) && age >= 0 && age <= 6 * 3600000,
    "Readiness receipt is stale or future dated",
  );
  requireCondition(
    receipt.api?.sha === sha &&
      receipt.worker?.sha === sha &&
      receipt.api.deploymentId &&
      receipt.worker.deploymentId,
    "Backend images are not the candidate",
  );
  requireCondition(
    receipt.index?.dirty === 0 &&
      Number.isSafeInteger(receipt.index.missing) &&
      receipt.index.missing >= 0 &&
      receipt.index.invalid === 0 &&
      receipt.index.preChangeFinalizers === 0,
    "Writers, index or old finalizers are not ready",
  );
  const migration = await readFile(
    new URL(
      "../../supabase/migrations/20261204000000_search_v2.sql",
      import.meta.url,
    ),
  );
  requireCondition(
    receipt.index.migrationHash ===
      createHash("sha256").update(migration).digest("hex"),
    "Schema receipt does not match candidate migration",
  );
  const policy = SEARCH_POLICIES[receipt.policy?.id];
  requireCondition(policy?.active, "Candidate calibration policy is inactive");
  for (const field of [
    "corpusHash",
    "embeddingModel",
    "ragModel",
    "dimension",
    "normalization",
    "relatedThreshold",
    "askThreshold",
  ] as const)
    requireCondition(
      receipt.policy[field] === policy[field],
      `Policy ${field} mismatch`,
    );
  requireCondition(
    receipt.api.origins.length > 0 &&
      receipt.api.origins.every(
        (origin) => new URL(origin).protocol === "https:",
      ),
    "Missing real API replicas",
  );
  requireCondition(
    /^[A-Za-z0-9_-]+$/.test(receipt.keys?.id) &&
      receipt.keys.replicaRoundTrips === receipt.api.origins.length ** 2,
    "Shared key compatibility not proved across replicas",
  );
  requireCondition(
    Number.isSafeInteger(receipt.qualification?.artifactId) &&
      /^[0-9a-f]{64}$/.test(receipt.qualification.sha256),
    "Missing qualification artifact",
  );
  for (const gate of qualificationGates)
    requireCondition(
      receipt.qualification.gates[gate] === true,
      `Qualification gate is open: ${gate}`,
    );
  const metrics = receipt.qualification.metrics;
  requireCondition(
    metrics.precision >= 0.9 &&
      metrics.recovery >= 18 &&
      metrics.abstention >= 19 &&
      metrics.grounding >= 0.95 &&
      metrics.answered >= 18,
    "Heldout qualification does not meet the approved targets",
  );
}

async function github(path: string) {
  requireCondition(process.env.GH_TOKEN, "Missing GitHub provenance token");
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
    },
    signal: AbortSignal.timeout(10000),
  });
  requireCondition(
    response.ok,
    `GitHub provenance request failed (${response.status})`,
  );
  return response.json();
}
export async function validateProvenance(
  receipt: ReadinessReceipt,
  artifactId: number,
  repository: string,
  sha: string,
) {
  const artifact = await github(
    `/repos/${repository}/actions/artifacts/${artifactId}`,
  );
  requireCondition(
    !artifact.expired &&
      artifact.name === `search-backend-readiness-${sha}` &&
      artifact.workflow_run?.id === receipt.runId,
    "Readiness artifact provenance mismatch",
  );
  const run = await github(
    `/repos/${repository}/actions/runs/${receipt.runId}`,
  );
  requireCondition(
    run.head_sha === sha &&
      run.head_branch === "main" &&
      run.event === "workflow_dispatch" &&
      run.path === ".github/workflows/search-readiness.yml" &&
      run.status === "completed" &&
      run.conclusion === "success",
    "Readiness producer is not a successful trusted same-SHA main run",
  );
  const qualification = await github(
    `/repos/${repository}/actions/artifacts/${receipt.qualification.artifactId}`,
  );
  requireCondition(
    !qualification.expired &&
      qualification.name === `search-qualification-${sha}` &&
      qualification.workflow_run?.head_sha === sha,
    "Qualification artifact is absent or mismatched",
  );
  const qualificationRun = await github(
    `/repos/${repository}/actions/runs/${qualification.workflow_run.id}`,
  );
  requireCondition(
    qualificationRun.head_sha === sha &&
      qualificationRun.head_branch === "main" &&
      qualificationRun.path === ".github/workflows/search-qualification.yml" &&
      qualificationRun.conclusion === "success",
    "Qualification producer is not trusted",
  );
}
if (import.meta.main) {
  const [path, sha, repository, artifact] = process.argv.slice(2);
  const receipt: ReadinessReceipt = JSON.parse(await readFile(path, "utf8"));
  await validateReceipt(receipt, sha, repository, receipt.runId);
  await validateProvenance(receipt, Number(artifact), repository, sha);
  // Re-probe the public candidate immediately before publication. The workflow
  // separately verifies the GitHub attestation binding these exact file bytes.
  const allowed = JSON.parse(
    process.env.SEARCH_READINESS_API_ORIGINS || "[]",
  ) as string[];
  requireCondition(
    allowed.length === receipt.api.origins.length &&
      allowed.every((origin) => receipt.api.origins.includes(origin)),
    "API replica allowlist mismatch",
  );
  requireCondition(
    process.env.SEARCH_READINESS_ACCESS_TOKEN,
    "Missing authenticated live capability probe",
  );
  for (const origin of allowed) {
    const health = await fetch(new URL("/health", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    }).then((response) => response.json());
    requireCondition(
      health.status === "ok" && health.buildSha === sha,
      "Live API is not the candidate",
    );
    const response = await fetch(`${origin}/api/v1/search/v2/capabilities`, {
      headers: {
        Authorization: `Bearer ${process.env.SEARCH_READINESS_ACCESS_TOKEN}`,
      },
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(3000),
    });
    const capabilities = await response.json();
    requireCondition(
      response.ok &&
        capabilities.version === 2 &&
        ["ready", "limited"].includes(capabilities.find) &&
        capabilities.ask === "ready" &&
        capabilities.policyVersion === receipt.policy.id &&
        capabilities.indexVersion === 1,
      "Live V2 capability is not enabled",
    );
  }
  console.log(
    JSON.stringify({
      event: "search_publication_gate_passed",
      sha,
      runId: receipt.runId,
      artifactId: Number(artifact),
    }),
  );
}
