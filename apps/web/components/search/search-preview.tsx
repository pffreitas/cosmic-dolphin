"use client";
import * as React from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useSearchSession } from "@/components/providers/search-provider";
import { EvidenceText, FIELD_LABEL } from "./search-v2-row";
export function SearchPreview({ onOpen }: { onOpen: (id: string) => void }) {
  const { state, session } = useSearchSession(),
    preview = state.preview;
  const returnFocus = React.useRef<{ element: HTMLElement; epoch: number }>();
  return (
    <Sheet
      open={!!preview}
      onOpenChange={(open) => {
        if (!open) session.closePreview();
      }}
    >
      <SheetContent
        onOpenAutoFocus={() => {
          returnFocus.current = {
            element: document.activeElement as HTMLElement,
            epoch: state.epoch,
          };
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocus.current;
          if (target?.epoch === state.epoch && target.element?.isConnected)
            target.element.focus();
        }}
        className="flex w-full flex-col overflow-y-auto [&>button]:size-11 sm:max-w-lg"
      >
        <SheetTitle className="pr-8">
          {/* The save's title, so serif, set on its own element. */}
          <span className="block type-title-2 [overflow-wrap:anywhere]">
            {preview?.title ?? "Preview match"}
          </span>
        </SheetTitle>
        <SheetDescription>
          {preview?.domain ?? "Inspect the exact search evidence."}
        </SheetDescription>
        {preview?.phase === "loading" ? (
          <p role="status" className="type-body-sm">Loading evidence…</p>
        ) : null}
        {preview?.evidence && preview.phase === "ready" ? (
          <div className="my-5">
            <p className="mb-3 type-body-sm font-medium text-fg-secondary">
              {FIELD_LABEL[preview.evidence.field]}
              {preview.historical ? " · Historical excerpt, offline" : ""}
            </p>
            <blockquote className="whitespace-pre-wrap break-words type-reader">
              <EvidenceText evidence={preview.evidence} />
            </blockquote>
          </div>
        ) : null}
        {preview?.phase === "changed" ? (
          <div className="my-5" role="status">
            <p className="type-body-sm">Source changed or expired. This quote was removed.</p>
            <Button
              variant="primary"
              className="mt-4 min-h-11"
              onClick={() => void session.refresh()}
            >
              Refresh results
            </Button>
          </div>
        ) : null}
        {preview?.phase === "error" ? (
          <div className="my-5" role="status">
            <p className="type-body-sm">Evidence is unavailable. Try again.</p>
            <Button
              variant="secondary"
              className="mt-4 min-h-11"
              onClick={() => {
                const hit = state.rows.find(
                  (h) => h.evidence.evidenceToken === preview.token,
                );
                const passage = state.answer?.sources
                  .flatMap((s) => s.passages)
                  .find((p) => p.evidenceToken === preview.token);
                if (hit || passage)
                  void session.preview(
                    preview.bookmarkId,
                    preview.title,
                    preview.domain,
                    hit?.evidence ?? passage!,
                  );
              }}
            >
              Retry preview
            </Button>
          </div>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            variant="secondary"
            className="min-h-11"
            onClick={() => session.closePreview()}
          >
            Close preview
          </Button>
          {preview && preview.phase !== "changed" ? (
            <Button
              variant="primary"
              className="min-h-11"
              onClick={() => onOpen(preview.bookmarkId)}
            >
              Open save
            </Button>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
