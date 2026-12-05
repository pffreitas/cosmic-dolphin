import { it, expect } from "bun:test";
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { mkdtemp, writeFile, rm, readFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { qualify, validateQualificationEvidence } from "./qualify";
import { chooseRelatedThreshold, semanticMetrics, type SearchEvaluationQuery } from "../../packages/shared/src/services/search-evaluation";

const sha = "a".repeat(40);
it.each(["qualification", "judge-only", "judge-only-existing"])("rejects development Related recovery failure at %s", async (mode) => {
  // Synthetic signed unit-test inputs only, never candidate acceptance evidence.
  const directory = await mkdtemp(join(tmpdir(), "search-development-control-"));
  const corpus = JSON.parse(await readFile(new URL("../fixtures/search/corpus-and-key-v1.json", import.meta.url), "utf8"));
  const queries = corpus.queries as SearchEvaluationQuery[];
  let missing = 0;
  const observations = queries.map(query => ({ queryId: query.id, hits:
    query.kind === "no-evidence" || (query.split === "development" && query.kind === "related-only" && missing++ < 6)
      ? [] : [{ bookmarkId: query.relevantBookmarkIds[0], similarity: 0.8, originalArticle: true }] }));
  const threshold = chooseRelatedThreshold(queries, observations)!;
  expect(threshold).toBe(-1);
  expect(semanticMetrics(queries, observations, threshold, "development")).toMatchObject({ precision: 1, recovered: 14, pass: false });
  expect(semanticMetrics(queries, observations, threshold, "heldout").pass).toBe(true);
  const answers = queries.map(query => ({ queryId: query.id, threshold, outcome: query.kind === "answerable" ? "answered" : "abstained", text: query.kind === "answerable" ? "Synthetic test claim [1]." : "", claims: query.kind === "answerable" ? [{ index: 0, text: "Synthetic test claim [1].", sourceNumbers: [1], hash: "a".repeat(64) }] : [] }));
  const judgments = answers.flatMap(answer => answer.claims.map(claim => ({ queryId: answer.queryId, threshold, claimIndex: claim.index, claimHash: claim.hash, supported: true, reviewer: "synthetic-unit-test-reviewer", reviewerKind: "human", reviewedAt: new Date().toISOString() })));
  const corpusHash = createHash("sha256").update(JSON.stringify(corpus)).digest("hex");
  const files = {
    "corpus.json": corpus,
    "similarity-observations.json": { corpusHash, model: "unit-embedding", observations },
    "answer-observations.json": { corpusHash, model: "unit-rag", answers },
    "grounding-judgments.json": judgments,
    "frozen-policy-selection.json": { corpusHash, embeddingModel: "unit-embedding", ragModel: "unit-rag", relatedThreshold: threshold, askThreshold: threshold },
  };
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  try {
    const hashes: Record<string, string> = {};
    for (const [name, value] of Object.entries(files)) {
      const bytes = JSON.stringify(value);
      await writeFile(join(directory, name), bytes);
      hashes[name] = createHash("sha256").update(bytes).digest("hex");
    }
    const payload = { version: 1, sha, createdAt: new Date().toISOString(), files: hashes };
    const path = join(directory, "manifest.json");
    await writeFile(path, JSON.stringify({ payload, signatures: [{ reviewerKeyId: "synthetic-unit-test-reviewer", signatureBase64: sign(null, Buffer.from(JSON.stringify(payload)), privateKey).toString("base64") }] }));
    if (mode === "qualification") {
      await expect(qualify(path, sha, { "synthetic-unit-test-reviewer": publicKey.export({ format: "pem", type: "spki" }).toString() })).rejects.toThrow("Development Related recovery/positive controls failed");
      return;
    }
    if (mode === "judge-only") await rm(join(directory, "frozen-policy-selection.json"));
    const child = Bun.spawn([process.execPath, new URL("../evaluate-search.ts", import.meta.url).pathname, "--judge-only", "--input", join(directory, "corpus.json"), "--output", directory, "--judgments", join(directory, "grounding-judgments.json")], { stdout: "pipe", stderr: "pipe" });
    const error = await new Response(child.stderr).text();
    expect(await child.exited).toBe(0);
    expect(error).toBe("");
    await expect(access(join(directory, "frozen-policy-selection.json"))).rejects.toThrow();
    const metrics = JSON.parse(await readFile(join(directory, "human-rated-metrics.json"), "utf8"));
    expect(metrics.relatedDevelopment).toMatchObject({ recovered: 14, pass: false });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

it("rejects unsigned, stale, foreign-candidate and tampered evidence intake", async () => {
  const directory = await mkdtemp(join(tmpdir(), "search-qualification-")),
    path = join(directory, "manifest.json");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const keys = {
    reviewer: publicKey.export({ format: "pem", type: "spki" }).toString(),
  };
  const payload = {
    version: 1,
    sha,
    createdAt: new Date().toISOString(),
    files: {
      "corpus.json": createHash("sha256").update("original").digest("hex"),
    },
  };
  const signed = (value: typeof payload) => ({
    payload: value,
    signatures: [
      {
        reviewerKeyId: "reviewer",
        signatureBase64: sign(
          null,
          Buffer.from(JSON.stringify(value)),
          privateKey,
        ).toString("base64"),
      },
    ],
  });
  try {
    await writeFile(path, JSON.stringify({ payload }));
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "No trusted human reviewer signature",
    );
    await writeFile(
      path,
      JSON.stringify(
        signed({
          ...payload,
          createdAt: new Date(Date.now() - 8 * 86400000).toISOString(),
        }),
      ),
    );
    await expect(qualify(path, sha, keys)).rejects.toThrow("stale");
    await writeFile(
      path,
      JSON.stringify(signed({ ...payload, sha: "b".repeat(40) })),
    );
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "candidate mismatch",
    );
    await writeFile(path, JSON.stringify(signed(payload)));
    await writeFile(join(directory, "corpus.json"), "tampered");
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "hash or bound mismatch",
    );
    const envelope = signed(payload);
    envelope.payload.createdAt = new Date(Date.now() - 1000).toISOString();
    await writeFile(path, JSON.stringify(envelope));
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "No trusted human reviewer signature",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("keeps simulator, incomplete human observations and missing numeric capacity receipts closed", () => {
  const files = new Set(["raw.json"]),
    common = { sha, pass: true, receipts: ["raw.json"] };
  expect(() =>
    validateQualificationEvidence(
      "physicalIosProxy",
      {
        ...common,
        gate: "physicalIosProxy",
        deviceKind: "simulator",
        platform: "ios",
        checks: {
          incremental: true,
          abort: true,
          eof: true,
          actualProxy: true,
        },
      },
      sha,
      files,
    ),
  ).toThrow("not physical");
  expect(() =>
    validateQualificationEvidence(
      "spokenAccessibility",
      {
        ...common,
        gate: "spokenAccessibility",
        observerKind: "human",
        checks: { keyboard: true },
      },
      sha,
      files,
    ),
  ).toThrow("incomplete");
  expect(() =>
    validateQualificationEvidence(
      "linuxCapacity",
      {
        ...common,
        gate: "linuxCapacity",
        runtime: "linux",
        owners: 10,
        savesPerOwner: 10000,
        chunksPerOwner: 250000,
        rttMs: 50,
        megabitsPerSecond: 5,
        largerObservedCorpusTested: true,
      },
      sha,
      files,
    ),
  ).toThrow("incomplete");
  expect(() =>
    validateQualificationEvidence(
      "physicalAndroidProxy",
      { ...common, gate: "physicalAndroidProxy", synthetic: true },
      sha,
      files,
    ),
  ).toThrow("Unqualified");
});
