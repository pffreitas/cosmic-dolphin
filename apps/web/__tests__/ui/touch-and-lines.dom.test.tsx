import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Select, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchV2Answer } from "@/components/search/search-v2-answer";

describe("touch size and line height", () => {
  it("gives the shared select 44px for a finger", () => {
    const html = renderToStaticMarkup(
      <Select>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
      </Select>,
    );
    expect(html).toContain("[@media(pointer:coarse)]:min-h-11");
  });

  it("keeps a citation's 44px target out of the line's height", () => {
    const html = renderToStaticMarkup(
      <SearchV2Answer
        answer={{
          runId: "r1",
          query: "q",
          scope: { kind: "global" } as never,
          text: "A claim. [1]",
          phase: "answered",
          sources: [
            { number: 1, bookmarkId: "b", title: "A save", domain: "a.example", passages: [{ evidenceToken: "e" } as never] },
          ],
        }}
        online
        canRetry
        onStop={vi.fn()}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
        onPreview={vi.fn()}
      />,
    );
    const citation = html.match(/<button[^>]*aria-label="Preview source 1: A save"[^>]*>/)![0];
    expect(citation).toContain("touch-target");
    expect(citation).not.toContain("min-h-11");
    expect(citation).toContain("[@media(pointer:coarse)]:min-w-11");
  });

  it("lets the comment box grow with the reader's text size", () => {
    // Drawn from the real thread, and kept equal to it by the design guide test.
    const comments = readFileSync("../../docs/design-system/guide/specimens/comments.html", "utf8");
    expect(comments.match(/<textarea[^>]*>/)![0]).toContain("max-sm:text-[length:max(16px,1rem)]");
  });
});
