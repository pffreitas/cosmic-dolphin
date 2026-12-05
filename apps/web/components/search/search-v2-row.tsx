"use client";
import type { SearchEvidenceV2, SearchHitV2 } from "@cosmic-dolphin/api-client";
import { Button } from "@/components/ui/button";
import { focusRing } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils";

export const FIELD_LABEL: Record<SearchEvidenceV2["field"], string> = {
  title: "Title",
  url: "URL",
  tags: "Tags",
  description: "Description",
  private_description: "Private description",
  note: "Note",
  generated_summary: "Generated summary",
  article: "Original article",
  content: "Stored content · Find only",
};
export function EvidenceText({ evidence }: { evidence: SearchEvidenceV2 }) {
  const chars = Array.from(evidence.text);
  let at = 0;
  const nodes: React.ReactNode[] = [];
  for (const range of evidence.ranges) {
    if (
      !Number.isInteger(range.start) ||
      !Number.isInteger(range.end) ||
      range.start < at ||
      range.end > chars.length ||
      range.end <= range.start
    )
      continue;
    nodes.push(chars.slice(at, range.start).join(""));
    nodes.push(
      <mark
        key={`${range.start}:${range.end}`}
        className="rounded-xs bg-[color:var(--cd-hl-bg)] text-fg"
      >
        {chars.slice(range.start, range.end).join("")}
      </mark>,
    );
    at = range.end;
  }
  nodes.push(chars.slice(at).join(""));
  return <>{nodes}</>;
}
export function SearchV2Row({
  hit,
  onOpen,
  onPreview,
  evidenceRejected = false,
}: {
  hit: SearchHitV2;
  onOpen: () => void;
  onPreview: () => void;
  evidenceRejected?: boolean;
}) {
  const flags = [
    hit.isRead ? "Read" : "Unread",
    hit.isArchived ? "Archive" : null,
    hit.isPrivateLink ? "Private link" : null,
    hit.processingStatus === "failed"
      ? "Processing failed"
      : hit.processingStatus === "processing"
        ? "Processing"
        : hit.processingStatus === "idle"
          ? "Not processed"
          : null,
  ];
  return (
    <li className="border-b border-line py-5">
      <button
        type="button"
        aria-label={`Open ${hit.title || hit.domain}`}
        onClick={onOpen}
        className={cn(
          "block w-full rounded-xs text-left hover:bg-bg-subtle",
          focusRing,
        )}
      >
        <p className="mb-2 flex flex-wrap gap-x-2 font-sans text-sm text-fg-secondary">
          <span>{hit.domain}</span>
          <span>
            · Saved{" "}
            {hit.savedAt.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          {hit.readingTimeMinutes ? (
            <span>· {hit.readingTimeMinutes} min</span>
          ) : null}
        </p>
        {hit.collectionPath.length ? (
          <p className="mb-2 text-sm text-fg-tertiary">
            {hit.collectionPath.map((c) => c.name).join(" › ")}
          </p>
        ) : null}
        <h2 className="mb-3 break-words font-serif text-2xl font-semibold leading-tight tracking-tight">
          {hit.title || hit.domain}
        </h2>
        <p className="mb-1 text-sm text-fg-secondary">
          {hit.match === "related" ? "Related" : "Literal match"} ·{" "}
          {FIELD_LABEL[hit.evidence.field]}
        </p>
        <p className="break-words text-sm leading-relaxed text-fg-secondary">
          {evidenceRejected ? (
            "This match’s source changed. Refresh results to inspect it."
          ) : (
            <EvidenceText evidence={hit.evidence} />
          )}
        </p>
      </button>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[...flags.filter(Boolean), ...hit.tags].map((flag, i) => (
            <span
              key={`${flag}:${i}`}
              className="rounded-pill border border-line px-2 py-1 text-xs text-fg-secondary"
            >
              {flag}
            </span>
          ))}
        </div>
        <Button variant="ghost" className="min-h-11" onClick={onPreview}>
          Preview match
        </Button>
      </div>
      {hit.displayTruncated.length ? (
        <p className="mt-2 text-xs text-fg-tertiary">
          Some display fields are shortened. Open the save for full text.
        </p>
      ) : null}
    </li>
  );
}
