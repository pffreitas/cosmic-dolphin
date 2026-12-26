import * as React from "react";

import { cn } from "@/lib/utils";
import { AiCallout, AiKeyPoint, AiKeyPoints } from "@/components/ai/ai-callout";
import { ProvenanceRow } from "@/components/provenance-row";

/**
 * The window frame for the signed-out product views, and the brief the auth
 * pages show beside their form.
 *
 * Each view is built from the product's own components with illustrative
 * content, never a screenshot and never a mock drawn to look like the app. If
 * a part changes, these pages change with it; the marketing cannot promise a
 * product that no longer exists.
 *
 * They are inert: `inert` on each frame takes every link and button inside out
 * of the tab order and the accessibility tree, and the frame carries a label
 * that says what it depicts.
 */

/** Next's React 19 runtime treats inert as boolean; the React 18 HTML exporter
 * forwards it as a string. Preserve the native attribute in both renderers. */
export const INERT = {
  inert: Number.parseInt(React.version, 10) >= 19 ? true : "",
} as React.HTMLAttributes<HTMLDivElement>;

/** A browser-less app window: hairline, 12px frame radius, the dialog shadow. */
export function AppWindow({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <figure
      aria-label={label}
      className={cn(
        "relative m-0 overflow-hidden rounded-lg border border-line bg-bg",
        "shadow-[var(--cd-shadow-dialog)]",
        className,
      )}
    >
      <div {...INERT} className="pointer-events-none select-none">
        {children}
      </div>
    </figure>
  );
}

/** The Cosmic brief, on its own: summary, key points, and the sources line. */
export function BriefVignette({ className }: { className?: string }) {
  return (
    <figure
      aria-label="A Cosmic brief: a short summary with key points, naming the article it was written from."
      className={cn("m-0", className)}
    >
      <div {...INERT} className="pointer-events-none select-none">
        <AiCallout
          label="Cosmic brief"
          meta="11 min article"
          className="bg-bg-panel shadow-[var(--cd-shadow-popover)]"
          footer={
            <ProvenanceRow
              sources={[{ domain: "alistapart.com" }]}
              action="summarised from the full article"
            />
          }
        >
          <p className="m-0 type-body text-fg-secondary">
            Two decades of eye-tracking agree on less than the discourse claims:
            line length and leading matter, but the paragraph — not the line —
            is the unit readers actually budget attention by.
          </p>
          <AiKeyPoints className="mt-4">
            <AiKeyPoint term="Measure.">Comprehension holds from 45 to 75 characters.</AiKeyPoint>
            <AiKeyPoint term="Paragraphs.">Readers skip by block, not by line.</AiKeyPoint>
          </AiKeyPoints>
        </AiCallout>
      </div>
    </figure>
  );
}
