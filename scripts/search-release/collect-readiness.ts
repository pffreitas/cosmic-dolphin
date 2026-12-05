import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createDatabase } from "@cosmic-dolphin/shared";
import { sql } from "kysely";
import { loadSearchV2Controls } from "../../packages/shared/src/services/search-v2.config";
import {
  validateReceipt,
  qualificationGates,
  github,
  type ReadinessReceipt,
} from "./readiness";
import {
  registeredException,
  validateAuthorization,
  validateExceptionProvenance,
  type SearchReleaseAuthorization,
} from "./authorization";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}
const sha = required("GITHUB_SHA"),
  repository = required("GITHUB_REPOSITORY"),
  runId = Number(required("GITHUB_RUN_ID"));
const controls = loadSearchV2Controls();
if (!controls?.enabled || !controls.askEnabled || !controls.policy.active)
  throw new Error("Candidate policy and V2 controls are inactive");
let releaseAuthorization: SearchReleaseAuthorization;
if (process.env.SEARCH_RELEASE_EXCEPTION_ID) {
  if (process.argv[2] !== "-")
    throw new Error("Exception collection cannot use a qualification artifact");
  releaseAuthorization = registeredException(
    process.env.SEARCH_RELEASE_EXCEPTION_ID,
    sha,
    repository,
  );
  await validateExceptionProvenance(
    releaseAuthorization,
    sha,
    repository,
    github,
  );
} else {
  const qualificationBytes = await readFile(process.argv[2]),
    qualification = JSON.parse(qualificationBytes.toString("utf8"));
  if (
    qualification.sha !== sha ||
    qualification.provenance !== "actual-candidate-proof" ||
    qualificationGates.some((gate) => qualification.gates?.[gate] !== true)
  )
    throw new Error("Candidate qualification is incomplete");
  const selection = qualification.policy,
    p = controls.policy;
  if (
    !selection ||
    selection.corpusHash !== p.corpusHash ||
    selection.embeddingModel !== p.embeddingModel ||
    selection.ragModel !== p.ragModel ||
    selection.relatedThreshold !== p.relatedThreshold ||
    selection.askThreshold !== p.askThreshold
  )
    throw new Error(
      "Qualified calibration does not match the activated policy",
    );
  releaseAuthorization = {
    kind: "qualified",
    qualification: {
      artifactId: Number(required("SEARCH_QUALIFICATION_ARTIFACT_ID")),
      sha256: createHash("sha256").update(qualificationBytes).digest("hex"),
      gates: qualification.gates,
      metrics: qualification.metrics,
    },
  };
}
validateAuthorization(releaseAuthorization, controls.policy, sha, repository);
const db = createDatabase(required("DATABASE_URL"));
const deployment = async (id: string, component: "services" | "workers") => {
  const response = await fetch(`https://api.digitalocean.com/v2/apps/${id}`, {
    headers: {
      Authorization: `Bearer ${required("DIGITALOCEAN_ACCESS_TOKEN")}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw new Error(`Deployment probe failed (${response.status})`);
  const { app } = await response.json();
  const active = app.active_deployment;
  if (
    active?.phase !== "ACTIVE" ||
    active.spec?.[component]?.length !== 1 ||
    active.spec[component][0].image?.tag !== sha
  )
    throw new Error("Active backend image is not the candidate");
  return { deploymentId: active.id, sha, createdAt: active.created_at };
};
try {
  const api = await deployment(required("SEARCH_API_APP_ID"), "services"),
    worker = await deployment(required("SEARCH_WORKER_APP_ID"), "workers");
  const indexes = await sql<{
    dirty: string;
    missing: string;
    invalid: string;
    old: string;
  }>`select
    (select count(*) from bookmarks where search_document_version<>1)::text dirty,
    (select count(*) from scraped_url_contents s where coalesce(s.content,'')<>'' and not exists(select 1 from content_chunks c join text_chunks t on t.chunk_id=c.id where c.scraped_content_id=s.id and c.generation=s.active_chunk_generation and c.source_version=s.search_source_version and t.embedding_model=${controls.policy.embeddingModel} and t.embedding is not null))::text missing,
    (select count(*) from scraped_url_contents s where active_chunk_generation is not null and not search_generation_valid(s.id,s.search_source_version,s.active_chunk_generation,s.search_text))::text invalid,
    (select count(*) from bookmark_processing_runs where ended_at is null and started_at<${new Date(worker.createdAt)})::text old`.execute(
    db,
  );
  const triggers = await sql<{
    count: string;
  }>`select count(*)::text from pg_trigger where not tgisinternal and tgname=any(array['search_bookmark_revision','search_source_revision','search_source_changed','search_collection_changed','search_embedding_changed','search_chunk_changed','search_chunk_added'])`.execute(
    db,
  );
  if (Number(triggers.rows[0].count) !== 7)
    throw new Error("Current writer/source/index triggers are missing");
  const origins = JSON.parse(
      required("SEARCH_READINESS_API_ORIGINS"),
    ) as string[],
    authorization = `Bearer ${required("SEARCH_READINESS_ACCESS_TOKEN")}`;
  if (
    !origins.length ||
    new Set(origins).size !== origins.length ||
    origins.some((origin) => new URL(origin).protocol !== "https:")
  )
    throw new Error("Real replica origins are required");
  const request = async (origin: string, path: string, body?: unknown) => {
    const response = await fetch(`${origin}/api/v1/search/v2/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: authorization,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok)
      throw new Error(`Live V2 ${path} probe failed (${response.status})`);
    return response.json();
  };
  let roundTrips = 0;
  for (const origin of origins) {
    const health = await fetch(new URL("/health", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    }).then((response) => response.json());
    if (health.status !== "ok" || health.buildSha !== sha)
      throw new Error("API process is not the candidate");
    const capability = await request(origin, "capabilities");
    if (
      capability.version !== 2 ||
      !["ready", "limited"].includes(capability.find) ||
      capability.ask !== "ready" ||
      capability.indexVersion !== 1 ||
      capability.policyVersion !== controls.policy.id
    )
      throw new Error("Live policy/capability mismatch");
    const body = {
      intent: {
        query: "Search readiness probe",
        scope: { archive: "all", readStatus: "all", dateRange: "any" },
      },
      mode: "literal",
      limit: 1,
    };
    const page = await request(origin, "query", body);
    if (
      !page.nextCursor ||
      !page.hits[0]?.evidence?.evidenceToken ||
      !page.nextCursor.startsWith(required("SEARCH_TOKEN_KEY_ID") + ".")
    )
      throw new Error("Owned readiness probe saves/cursor are missing");
    for (const destination of origins) {
      await request(destination, "query", { ...body, cursor: page.nextCursor });
      const resolved = await request(destination, "evidence", {
        evidenceToken: page.hits[0].evidence.evidenceToken,
      });
      if (
        resolved.bookmarkId !== page.hits[0].bookmarkId ||
        resolved.evidence?.evidenceToken !==
          page.hits[0].evidence.evidenceToken ||
        resolved.evidence?.sourceVersion !== page.hits[0].evidence.sourceVersion
      )
        throw new Error("Owned current-source evidence round trip mismatch");
      roundTrips++;
    }
  }
  const migration = await readFile(
    new URL(
      "../../supabase/migrations/20261204000000_search_v2.sql",
      import.meta.url,
    ),
  );
  const row = indexes.rows[0],
    p = controls.policy;
  const receipt: ReadinessReceipt = {
    version: 1,
    sha,
    repository,
    runId,
    generatedAt: new Date().toISOString(),
    api: { ...api, origins },
    worker,
    index: {
      migrationHash: createHash("sha256").update(migration).digest("hex"),
      dirty: Number(row.dirty),
      missing: Number(row.missing),
      invalid: Number(row.invalid),
      preChangeFinalizers: Number(row.old),
    },
    policy: {
      id: p.id,
      corpusHash: p.corpusHash,
      embeddingModel: p.embeddingModel,
      ragModel: p.ragModel,
      dimension: p.dimension,
      normalization: p.normalization,
      relatedThreshold: p.relatedThreshold,
      askThreshold: p.askThreshold,
    },
    keys: {
      id: required("SEARCH_TOKEN_KEY_ID"),
      replicaRoundTrips: roundTrips,
    },
    authorization: releaseAuthorization,
  };
  await validateReceipt(receipt, sha, repository, runId);
  await writeFile(process.argv[3], JSON.stringify(receipt, null, 2) + "\n");
  console.log(
    JSON.stringify({
      event: "search_readiness_collected",
      sha,
      runId,
      index: receipt.index,
      replicas: origins.length,
      authorization: releaseAuthorization.kind,
    }),
  );
} finally {
  await db.destroy();
}
