import type { SearchIntentV2 } from "@cosmic-dolphin/api-client";

export interface SearchEvaluationQuery {
  id: string;
  split: "development" | "heldout";
  kind: "answerable" | "related-only" | "no-evidence";
  intent: SearchIntentV2;
  relevantBookmarkIds: string[];
  intendedBookmarkId: string | null;
  expectsAbstention: boolean;
  expectedAnswerFragment: string | null;
}
export interface SearchSimilarityObservation {
  queryId: string;
  hits: { bookmarkId: string; similarity: number; originalArticle: boolean }[];
}
export interface SearchAnswerObservation {
  queryId: string;
  threshold: number;
  outcome: "answered" | "abstained" | "error";
  text: string;
  claims: {
    index: number;
    text: string;
    sourceNumbers: number[];
    hash: string;
  }[];
}
export interface SearchGroundingJudgment {
  queryId: string;
  threshold: number;
  claimIndex: number;
  claimHash: string;
  supported: boolean;
  reviewer: string;
  reviewerKind: "human";
  reviewedAt: string;
}
export function validateEvaluationSplit(
  queries: SearchEvaluationQuery[],
): void {
  if (
    queries.length !== 120 ||
    new Set(queries.map((query) => query.id)).size !== 120
  )
    throw new Error("Evaluation requires 120 unique frozen queries");
  for (const split of ["development", "heldout"] as const) {
    for (const kind of ["answerable", "related-only", "no-evidence"] as const) {
      if (
        queries.filter((query) => query.split === split && query.kind === kind)
          .length !== 20
      )
        throw new Error(
          "Evaluation requires 20 queries per category and split",
        );
    }
  }
}
export function thresholdCandidates(
  observations: SearchSimilarityObservation[],
): number[] {
  return Array.from(
    new Set([
      -1,
      1,
      ...observations.flatMap((observation) =>
        observation.hits.map((hit) => hit.similarity),
      ),
    ]),
  )
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
}
export function semanticMetrics(
  queries: SearchEvaluationQuery[],
  observations: SearchSimilarityObservation[],
  threshold: number,
  split: SearchEvaluationQuery["split"],
) {
  let emitted = 0,
    relevant = 0,
    recovered = 0;
  for (const query of queries.filter((query) => query.split === split)) {
    const observation = observations.find(
      (observation) => observation.queryId === query.id,
    );
    if (!observation) throw new Error(`Missing observation ${query.id}`);
    const hits = observation.hits
      .filter((hit) => hit.similarity >= threshold)
      .slice(0, 5);
    emitted += hits.length;
    relevant += hits.filter((hit) =>
      query.relevantBookmarkIds.includes(hit.bookmarkId),
    ).length;
    if (
      query.kind === "related-only" &&
      hits.some((hit) => hit.bookmarkId === query.intendedBookmarkId)
    )
      recovered++;
  }
  return {
    precision: emitted ? relevant / emitted : null,
    emitted,
    relevant,
    recovered,
    pass: emitted > 0 && relevant / emitted >= 0.9 && recovered >= 18,
  };
}
export function chooseRelatedThreshold(
  queries: SearchEvaluationQuery[],
  observations: SearchSimilarityObservation[],
): number | undefined {
  return thresholdCandidates(
    observations.filter((observation) =>
      queries.some(
        (query) =>
          query.id === observation.queryId && query.split === "development",
      ),
    ),
  ).find((threshold) => {
    const metrics = semanticMetrics(
      queries,
      observations,
      threshold,
      "development",
    );
    return metrics.precision !== null && metrics.precision >= 0.9;
  });
}
export function answerMetrics(
  queries: SearchEvaluationQuery[],
  observations: SearchAnswerObservation[],
  judgments: SearchGroundingJudgment[],
  threshold: number,
  split: SearchEvaluationQuery["split"],
) {
  let abstained = 0,
    answered = 0,
    claims = 0,
    supported = 0,
    unjudged = 0,
    errors = 0;
  for (const query of queries.filter((query) => query.split === split)) {
    const observation = observations.find(
      (observation) =>
        observation.queryId === query.id && observation.threshold === threshold,
    );
    if (!observation) {
      errors++;
      continue;
    }
    if (query.kind === "no-evidence" && observation.outcome === "abstained")
      abstained++;
    if (query.kind === "answerable" && observation.outcome === "answered")
      answered++;
    if (observation.outcome === "error") errors++;
    for (const claim of observation.claims) {
      claims++;
      const judgment = judgments.find(
        (judgment) =>
          judgment.queryId === query.id &&
          judgment.threshold === threshold &&
          judgment.claimIndex === claim.index,
      );
      if (
        !judgment ||
        judgment.claimHash !== claim.hash ||
        judgment.reviewerKind !== "human" ||
        !judgment.reviewer ||
        !Number.isFinite(Date.parse(judgment.reviewedAt))
      )
        unjudged++;
      else if (judgment.supported) supported++;
    }
  }
  const grounding = claims && !unjudged ? supported / claims : null;
  return {
    abstained,
    answered,
    claims,
    supported,
    unjudged,
    grounding,
    errors,
    pass:
      abstained >= 19 &&
      answered >= 18 &&
      grounding !== null &&
      grounding >= 0.95 &&
      errors === 0,
  };
}
export function chooseAskThreshold(
  queries: SearchEvaluationQuery[],
  observations: SearchAnswerObservation[],
  judgments: SearchGroundingJudgment[],
  candidates: number[],
): number | undefined {
  for (const threshold of [...candidates].sort((a, b) => a - b)) {
    const development = queries.filter(
      (query) => query.split === "development",
    );
    if (
      development.some(
        (query) =>
          !observations.some(
            (observation) =>
              observation.queryId === query.id &&
              observation.threshold === threshold,
          ),
      )
    )
      return undefined;
    const metrics = answerMetrics(
      queries,
      observations,
      judgments,
      threshold,
      "development",
    );
    if (metrics.pass) return threshold;
    if (
      metrics.abstained >= 19 &&
      metrics.answered >= 18 &&
      metrics.errors === 0 &&
      metrics.grounding === null
    )
      return undefined;
  }
  return undefined;
}
