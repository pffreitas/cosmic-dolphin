"use client";
import type { SearchEvidenceV2, SearchHitV2 } from "@cosmic-dolphin/api-client";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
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
  // A word found in the title is marked there, not in a second copy of it.
  const inTitle =
    !evidenceRejected &&
    hit.match === "literal" &&
    hit.evidence.field === "title" &&
    hit.evidence.text === hit.title;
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
        <p className="nums mb-1.5 font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">
          {[
            hit.domain,
            `Saved ${hit.savedAt.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}`,
            hit.readingTimeMinutes ? `${hit.readingTimeMinutes} min` : null,
            hit.collectionPath.map((c) => c.name).join(" › "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <h2 className="mb-1.5 font-serif text-[20px] font-semibold leading-[1.3] tracking-[-.01em] [overflow-wrap:anywhere]">
          {inTitle ? <EvidenceText evidence={hit.evidence} /> : hit.title || hit.domain}
        </h2>
        {inTitle ? null : (
          <p className="max-w-[68ch] font-sans text-[13.5px] leading-[1.55] text-fg-secondary [overflow-wrap:anywhere]">
            {evidenceRejected ? (
              "This match’s source changed. Refresh results to inspect it."
            ) : (
              <>
                <b className="font-medium text-fg">
                  {hit.match === "related" ? "Related · " : ""}
                  {FIELD_LABEL[hit.evidence.field]}
                </b>{" "}
                <EvidenceText evidence={hit.evidence} />
              </>
            )}
          </p>
        )}
      </button>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {[...flags.filter(Boolean), ...hit.tags].map((flag, i) => (
            <Tag key={`${flag}:${i}`}>{flag}</Tag>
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
