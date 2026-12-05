import { it, expect } from "bun:test";
import { readFile } from "node:fs/promises";
import {
  validateEvaluationSplit,
  chooseRelatedThreshold,
  chooseAskThreshold,
  answerMetrics,
  type SearchEvaluationQuery,
  type SearchAnswerObservation,
  type SearchGroundingJudgment,
} from "../packages/shared/src/services/search-evaluation";

const corpus = JSON.parse(
  await readFile(
    new URL("./fixtures/search/corpus-and-key-v1.json", import.meta.url),
    "utf8",
  ),
) as { queries: SearchEvaluationQuery[] };
const queries = corpus.queries;

it("chooses Related candidates from development and keeps heldout observations outside selection", () => {
  validateEvaluationSplit(queries);
  const observations = queries.map((query) => ({
    queryId: query.id,
    hits:
      query.kind === "no-evidence"
        ? [
            {
              bookmarkId: "unrelated",
              similarity: query.split === "development" ? 0.2 : 0.99,
              originalArticle: false,
            },
          ]
        : [
            {
              bookmarkId: query.relevantBookmarkIds[0],
              similarity: 0.8,
              originalArticle: true,
            },
          ],
  }));
  expect(chooseRelatedThreshold(queries, observations)).toBe(0.8);
  expect(
    chooseRelatedThreshold(
      queries,
      observations.filter((row) =>
        queries.some(
          (query) => query.id === row.queryId && query.split === "development",
        ),
      ),
    ),
  ).toBe(0.8);
});

it("requires real hash-bound human judgments and resolves the lowest passing development Ask candidate", () => {
  // These are unit-test records only, never qualification evidence or actual ratings.
  const observations: SearchAnswerObservation[] = [-1, 0.8].flatMap(
    (threshold) =>
      queries.map((query) => ({
        queryId: query.id,
        threshold,
        outcome:
          query.kind === "answerable"
            ? ("answered" as const)
            : ("abstained" as const),
        text: query.kind === "answerable" ? "A fixture answer [1]." : "",
        claims:
          query.kind === "answerable"
            ? [
                {
                  index: 0,
                  text: "A fixture answer [1].",
                  sourceNumbers: [1],
                  hash: "a".repeat(64),
                },
              ]
            : [],
      })),
  );
  const judgments: SearchGroundingJudgment[] = observations.flatMap((answer) =>
    answer.claims.map((claim) => ({
      queryId: answer.queryId,
      threshold: answer.threshold,
      claimIndex: claim.index,
      claimHash: claim.hash,
      supported: true,
      reviewer: "unit-test-reviewer",
      reviewerKind: "human",
      reviewedAt: "2026-12-05T00:00:00Z",
    })),
  );
  expect(answerMetrics(queries, observations, [], -1, "development").pass).toBe(
    false,
  );
  expect(chooseAskThreshold(queries, observations, judgments, [0.8, -1])).toBe(
    -1,
  );
  expect(
    chooseAskThreshold(
      queries,
      observations,
      judgments.filter((row) => row.threshold === 0.8),
      [-1, 0.8],
    ),
  ).toBeUndefined();
  const wrongHashes = judgments.map((row) => ({
    ...row,
    claimHash: "b".repeat(64),
  }));
  expect(
    chooseAskThreshold(queries, observations, wrongHashes, [-1, 0.8]),
  ).toBeUndefined();
  const lowerFailed = observations.map((answer) =>
    answer.threshold === -1 &&
    queries.find((query) => query.id === answer.queryId)?.kind === "no-evidence"
      ? { ...answer, outcome: "answered" as const }
      : answer,
  );
  expect(chooseAskThreshold(queries, lowerFailed, judgments, [-1, 0.8])).toBe(
    0.8,
  );
});
