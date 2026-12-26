"use client";
import type {
  SearchAskSourceV2,
  SearchEvidenceV2,
} from "@cosmic-dolphin/api-client";
import { Button } from "@/components/ui/button";
import type { SearchAnswerState } from "@/lib/search/session";
import { scopeLabel } from "@/lib/search/intent";
import { focusRing } from "@/components/ui/focus-ring";
import { touchTarget } from "@/lib/touch-target";

export function failureCopy(code?: string, retryAfter?: number) {
  const copy: Record<string, string> = {
    RESULTS_CHANGED: "Your saves changed. Refresh results before continuing.",
    CURSOR_EXPIRED: "These results expired. Refresh from the first page.",
    INVALID_CURSOR: "This continuation is no longer valid. Refresh results.",
    NOT_FOUND:
      "This save or filter is no longer available. Reset filters explicitly to continue.",
    STREAM_INVALID:
      "Answer interrupted. The stream could not be verified. This answer is incomplete.",
    GROUNDING_FAILED:
      "Answer could not be verified. This answer is incomplete.",
    ASK_OUTPUT_LIMIT: "Answer reached its limit. This answer is incomplete.",
    ASK_TIMEOUT: "Answer timed out. This answer is incomplete.",
    ASK_UNAVAILABLE:
      "Ask is unavailable. Your search and scope are still here.",
    CAPABILITY_UNAVAILABLE:
      "Search is unavailable. Try again when the service is ready.",
    SEARCH_TIMEOUT: "Search timed out. Try again.",
    RATE_LIMITED: retryAfter
      ? `Limit reached. Retry in ${retryAfter} seconds.`
      : "Limit reached. Try again later.",
  };
  return copy[code ?? ""] ?? "Search is unavailable. Try again.";
}
export function SearchV2Answer({
  answer,
  online,
  canRetry,
  onStop,
  onRetry,
  onRemove,
  onPreview,
}: {
  answer: SearchAnswerState;
  online: boolean;
  canRetry: boolean;
  onStop: () => void;
  onRetry: () => void;
  onRemove: () => void;
  onPreview: (source: SearchAskSourceV2, evidence: SearchEvidenceV2) => void;
}) {
  const active = answer.phase === "preparing" || answer.phase === "streaming";
  const pieces = answer.text.split(/(\[\d+\])/g);
  const status =
    answer.phase === "preparing"
      ? "Preparing sources…"
      : answer.phase === "streaming"
        ? "Answering…"
        : answer.phase === "abstained"
          ? "Not enough original article evidence to answer."
          : answer.phase === "stopped"
            ? "Answer stopped. This answer is incomplete."
            : answer.phase === "error"
              ? failureCopy(answer.code, answer.retryAfter)
              : "Answer complete.";
  return (
    <aside
      aria-label="Answer"
      className="rounded-lg border border-line bg-bg-subtle p-5 sm:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-section">
          From your original articles
        </h2>
        <Button
          variant="ghost"
          aria-label="Remove answer"
          className="min-h-11"
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>
      <p className="mb-1 break-words type-body-sm text-fg-secondary">
        Answer for “{answer.query}”
      </p>
      <p className="mb-4 type-meta text-fg-tertiary">
        {scopeLabel(answer.scope)}
      </p>
      <p role="status" className="mb-4 type-body-sm text-fg-secondary">
        {status}
        {!online ? " Offline. Previously received answer is shown." : ""}
      </p>
      {answer.sources.length && answer.text ? (
        <div className="whitespace-pre-wrap break-words type-reader">
          {pieces.map((piece, i) => {
            const number = /^\[(\d+)\]$/.exec(piece)?.[1],
              source = answer.sources.find((s) => s.number === Number(number));
            return source ? (
              <button
                key={i}
                type="button"
                // The negative margin keeps the target from pushing its line apart. On
                // touch each is 44px wide, so [1][2] do not share a finger's space.
                className={`${touchTarget} -my-2 inline-flex h-8 min-w-8 [@media(pointer:coarse)]:min-w-11 items-center justify-center rounded-xs type-body-sm font-medium text-accent ${focusRing}`}
                aria-label={`Preview source ${number}: ${source.title}`}
                onClick={() => onPreview(source, source.passages[0])}
              >
                {piece}
              </button>
            ) : (
              <span key={i}>{piece}</span>
            );
          })}
        </div>
      ) : null}
      {answer.sources.length ? (
        <ol
          className="mt-5 space-y-2 border-t border-line pt-4"
          aria-label="Numbered sources"
        >
          {answer.sources.map((source) => (
            <li key={source.number}>
              <p className="break-words type-title-3">
                [{source.number}] {source.title}
              </p>
              <p className="type-meta text-fg-secondary">{source.domain}</p>
              {source.passages.map((evidence, i) => (
                <Button
                  key={evidence.evidenceToken}
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => onPreview(source, evidence)}
                >
                  Preview source {source.number}
                  {source.passages.length > 1 ? `, passage ${i + 1}` : ""}
                </Button>
              ))}
            </li>
          ))}
        </ol>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {active ? (
          <Button variant="secondary" className="min-h-11" onClick={onStop}>
            Stop answer
          </Button>
        ) : answer.phase !== "answered" && answer.phase !== "abstained" ? (
          <Button
            variant="secondary"
            className="min-h-11"
            disabled={!canRetry}
            onClick={onRetry}
          >
            Retry Ask
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
