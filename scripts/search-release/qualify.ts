import { createHash, createPublicKey, verify } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { qualificationGates } from "./readiness";
import {
  validateEvaluationSplit,
  thresholdCandidates,
  chooseRelatedThreshold,
  chooseAskThreshold,
  semanticMetrics,
  answerMetrics,
  type SearchEvaluationQuery,
  type SearchSimilarityObservation,
  type SearchAnswerObservation,
  type SearchGroundingJudgment,
} from "../../packages/shared/src/services/search-evaluation";

export function validateQualificationEvidence(
  gate: string,
  evidence: Record<string, unknown>,
  sha: string,
  boundFiles: ReadonlySet<string>,
) {
  const checks =
    evidence.checks && typeof evidence.checks === "object"
      ? (evidence.checks as Record<string, unknown>)
      : {};
  const number = (key: string) =>
    typeof evidence[key] === "number" ? (evidence[key] as number) : NaN;
  if (
    evidence.sha !== sha ||
    evidence.pass !== true ||
    evidence.synthetic === true ||
    evidence.gate !== gate
  )
    throw new Error(`Unqualified evidence ${gate}`);
  if (gate === "physicalIosProxy" || gate === "physicalAndroidProxy") {
    const platform = gate === "physicalIosProxy" ? "ios" : "android";
    if (
      evidence.deviceKind !== "physical" ||
      evidence.platform !== platform ||
      !["incremental", "abort", "eof", "actualProxy"].every(
        (check) => checks[check] === true,
      )
    )
      throw new Error(
        "Simulator/emulator proof is not physical proxy acceptance",
      );
  }
  if (
    gate === "spokenAccessibility" &&
    (evidence.observerKind !== "human" ||
      ![
        "voiceover",
        "talkback",
        "webScreenReader",
        "keyboard",
        "focus",
        "zoom",
        "reducedMotion",
      ].every((check) => checks[check] === true))
  )
    throw new Error("Spoken accessibility observation is incomplete");
  if (
    gate === "linuxCapacity" &&
    (![
      "owners",
      "savesPerOwner",
      "chunksPerOwner",
      "findP95Ms",
      "semanticMaxMs",
      "askFirstProseP95Ms",
      "successfulFindSamples",
    ].every((key) => Number.isFinite(number(key)) && number(key) >= 0) ||
      evidence.runtime !== "linux" ||
      number("owners") < 10 ||
      number("savesPerOwner") < 10000 ||
      number("chunksPerOwner") < 250000 ||
      number("findP95Ms") > 3000 ||
      number("semanticMaxMs") > 2000 ||
      number("askFirstProseP95Ms") > 8000 ||
      evidence.rttMs !== 50 ||
      evidence.megabitsPerSecond !== 5 ||
      evidence.largerObservedCorpusTested !== true ||
      number("successfulFindSamples") < 100 ||
      evidence.successfulOutputIdentityVerified !== true ||
      evidence.ownerAdmissionViolations !== 0 ||
      evidence.duplicateIds !== 0)
  )
    throw new Error("Exact Linux/proxy capacity proof is incomplete");
  if (
    !Array.isArray(evidence.receipts) ||
    !evidence.receipts.length ||
    evidence.receipts.some((name: string) => !boundFiles.has(name))
  )
    throw new Error(`Missing raw receipt files for ${gate}`);
}

export async function qualify(
  path: string,
  sha: string,
  publicKeys: Record<string, string>,
  now = Date.now(),
) {
  const envelope = JSON.parse(await readFile(path, "utf8")),
    payload = envelope.payload;
  if (
    payload?.version !== 1 ||
    payload.sha !== sha ||
    !/^[0-9a-f]{40}$/.test(sha)
  )
    throw new Error("Qualification candidate mismatch");
  const age = now - Date.parse(payload.createdAt);
  if (!Number.isFinite(age) || age < 0 || age > 7 * 86400000)
    throw new Error("Qualification is stale or future dated");
  const signed = new Set<string>();
  for (const signature of envelope.signatures ?? []) {
    const key = publicKeys[signature.reviewerKeyId];
    if (!key) continue;
    const publicKey = createPublicKey(key);
    if (publicKey.asymmetricKeyType !== "ed25519")
      throw new Error("Qualification reviewers use Ed25519 public keys");
    if (
      verify(
        null,
        Buffer.from(JSON.stringify(payload)),
        publicKey,
        Buffer.from(signature.signatureBase64, "base64"),
      )
    )
      signed.add(signature.reviewerKeyId);
  }
  if (!signed.size) throw new Error("No trusted human reviewer signature");
  const directory = resolve(dirname(path)),
    files: Record<string, Buffer> = {};
  for (const [name, hash] of Object.entries(payload.files ?? {})) {
    const file = resolve(directory, name);
    if (
      !file.startsWith(directory + "/") ||
      !/^[0-9a-f]{64}$/.test(String(hash))
    )
      throw new Error("Invalid evidence file binding");
    const bytes = await readFile(file);
    if (
      bytes.length > 32 * 1024 * 1024 ||
      createHash("sha256").update(bytes).digest("hex") !== hash
    )
      throw new Error("Evidence file hash or bound mismatch");
    files[name] = bytes;
  }
  const json = <T>(name: string): T => {
    if (!files[name]) throw new Error(`Missing bound evidence ${name}`);
    return JSON.parse(files[name].toString("utf8")) as T;
  };
  const corpus = json<{
      queries: SearchEvaluationQuery[];
      provenance?: { createdBeforeResults: boolean };
    }>("corpus.json"),
    similarities = json<{
      corpusHash: string;
      model: string;
      observations: SearchSimilarityObservation[];
    }>("similarity-observations.json"),
    answers = json<{
      corpusHash: string;
      model: string;
      answers: SearchAnswerObservation[];
    }>("answer-observations.json"),
    judgments = json<SearchGroundingJudgment[]>("grounding-judgments.json"),
    selection = json<{
      corpusHash: string;
      embeddingModel: string;
      ragModel: string;
      relatedThreshold: number;
      askThreshold: number;
    }>("frozen-policy-selection.json");
  validateEvaluationSplit(corpus.queries);
  const corpusHash = createHash("sha256")
    .update(files["corpus.json"])
    .digest("hex");
  if (
    !corpus.provenance?.createdBeforeResults ||
    similarities.corpusHash !== corpusHash ||
    answers.corpusHash !== corpusHash ||
    selection.corpusHash !== corpusHash ||
    selection.embeddingModel !== similarities.model ||
    selection.ragModel !== answers.model
  )
    throw new Error("Frozen independent corpus/model binding mismatch");
  if (
    judgments.some(
      (judgment) =>
        judgment.reviewerKind !== "human" || !signed.has(judgment.reviewer),
    )
  )
    throw new Error("Grounding is not signed by its trusted human reviewer");
  const developmentIds = new Set(
    corpus.queries
      .filter((query) => query.split === "development")
      .map((query) => query.id),
  );
  const candidates = thresholdCandidates(
    similarities.observations.filter((observation) =>
      developmentIds.has(observation.queryId),
    ),
  );
  if (
    chooseRelatedThreshold(corpus.queries, similarities.observations) !==
      selection.relatedThreshold ||
    chooseAskThreshold(
      corpus.queries,
      answers.answers,
      judgments,
      candidates,
    ) !== selection.askThreshold
  )
    throw new Error(
      "Threshold selection is not the lowest passing development choice",
    );
  const relatedDevelopment = semanticMetrics(
    corpus.queries,
    similarities.observations,
    selection.relatedThreshold,
    "development",
  );
  if (!relatedDevelopment.pass)
    throw new Error("Development Related recovery/positive controls failed");
  const related = semanticMetrics(
      corpus.queries,
      similarities.observations,
      selection.relatedThreshold,
      "heldout",
    ),
    ask = answerMetrics(
      corpus.queries,
      answers.answers,
      judgments,
      selection.askThreshold,
      "heldout",
    );
  if (!related.pass || !ask.pass)
    throw new Error("Heldout quality/positive controls/human grounding failed");
  for (const gate of qualificationGates) {
    const reference = payload.evidence?.[gate];
    if (!reference || !signed.has(reference.reviewerKeyId))
      throw new Error(`Missing signed qualification ${gate}`);
    const evidence = json<Record<string, unknown>>(reference.file);
    validateQualificationEvidence(
      gate,
      evidence,
      sha,
      new Set(Object.keys(files)),
    );
  }
  return {
    sha,
    provenance: "actual-candidate-proof",
    qualifiedAt: new Date(now).toISOString(),
    policy: selection,
    gates: Object.fromEntries(qualificationGates.map((gate) => [gate, true])),
    metrics: {
      precision: related.precision,
      recovery: related.recovered,
      abstention: ask.abstained,
      grounding: ask.grounding,
      answered: ask.answered,
    },
    humanReviewerKeyIds: Array.from(signed),
    manifestSha256: createHash("sha256")
      .update(await readFile(path))
      .digest("hex"),
  };
}
if (import.meta.main) {
  const result = await qualify(
    process.argv[2],
    process.env.GITHUB_SHA!,
    JSON.parse(process.env.SEARCH_PROOF_REVIEWER_PUBLIC_KEYS || "{}"),
  );
  await writeFile(process.argv[3], JSON.stringify(result, null, 2) + "\n");
  console.log(
    JSON.stringify({
      event: "search_qualification_validated",
      sha: result.sha,
      gates: result.gates,
    }),
  );
}
