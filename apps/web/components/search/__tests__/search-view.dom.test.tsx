import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchPageV2 } from "@cosmic-dolphin/api-client";
import { SearchSessionProvider } from "@/components/providers/search-provider";
import { SearchSession } from "@/lib/search/session";
import { GLOBAL_SCOPE } from "@/lib/search/intent";
import { SearchView } from "../search-view";
import { SearchV2Answer } from "../search-v2-answer";
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/search",
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: {} }),
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.clearAllMocks();
});
const page: SearchPageV2 = {
  version: 2,
  requestId: "id",
  intent: { query: "café", scope: GLOBAL_SCOPE },
  dateAnchor: new Date(),
  ownerRevision: "1",
  policyVersion: "1",
  coverage: {
    literal: "ok",
    semantic: "ok",
    status: "complete",
    unembeddedSaves: 0,
  },
  returnedCount: 1,
  hasMore: false,
  hits: [
    {
      bookmarkId: "save-id",
      title: "A café idea",
      domain: "example.com",
      sourceUrl: "https://example.com",
      savedAt: new Date(),
      updatedAt: new Date(),
      collectionPath: [],
      tags: [],
      isRead: false,
      isArchived: true,
      isPrivateLink: true,
      processingStatus: "failed",
      match: "literal",
      displayTruncated: [],
      evidence: {
        field: "note",
        origin: "owner_text",
        text: "💡 café is my note",
        ranges: [{ start: 2, end: 6 }],
        evidenceToken: "note-token",
      },
    },
  ],
};
async function setup() {
  window.history.replaceState({}, "", "/search");
  const api = {
    query: vi.fn().mockResolvedValue(page),
    capabilities: vi.fn().mockResolvedValue({ find: "ready", ask: "ready" }),
    ask: vi.fn(),
    facets: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
    evidence: vi.fn().mockResolvedValue({
      bookmarkId: page.hits[0].bookmarkId,
      title: page.hits[0].title,
      domain: page.hits[0].domain,
      evidence: page.hits[0].evidence,
    }),
  };
  const session = new SearchSession(
    { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    api as never,
  );
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => {
    session.setOwner("10000000-0000-4000-8000-000000000001", "signed-in");
    root?.render(
      <SearchSessionProvider session={session}>
        <SearchView />
      </SearchSessionProvider>,
    );
  });
  return { api, session };
}
describe("actual Search controls", () => {
  it("submits only Find, leaves Ask explicit, and exposes independent Open and Preview", async () => {
    const { session, api } = await setup();
    await act(async () => {
      session.setDraft("café");
    });
    act(() => fireEvent.submit(screen.getByRole("search")));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Open A café idea" }),
      ).toBeTruthy(),
    );
    expect(api.ask).not.toHaveBeenCalled();
    expect(document.querySelector("mark")?.textContent).toBe("café");
    expect(screen.getByText("Literal match · Note")).toBeTruthy();
    act(() =>
      fireEvent.click(screen.getByRole("button", { name: "Preview match" })),
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    expect(router.push).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open save" })).toBeTruthy(),
    );
    act(() =>
      fireEvent.click(screen.getByRole("button", { name: "Open save" })),
    );
    expect(router.push).toHaveBeenCalledWith("/bookmarks/save-id");
  });
  it("keeps prior rows while typing, disables new Ask and synchronously hides owner A on B", async () => {
    const { session } = await setup();
    await act(async () => {
      await session.find(page.intent);
      session.setDraft("unsent");
    });
    expect(
      (
        screen.getByRole("button", {
          name: "Submit search first",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "Open A café idea" }),
    ).toBeTruthy();
    await act(async () =>
      session.setOwner("10000000-0000-4000-8000-000000000002", "signed-in"),
    );
    expect(document.body.textContent).not.toContain("A café idea");
    expect(
      (
        screen.getByRole("textbox", {
          name: "Search all your saves",
        }) as HTMLInputElement
      ).value,
    ).toBe("");
  });
  it("offers unavailable recovery without an HTTP error and keeps Ask deliberate after recovery", async () => {
    const { session, api } = await setup();
    await act(async () => {
      await session.find(page.intent);
      api.capabilities.mockResolvedValue({
        find: "limited",
        ask: "unavailable",
        reason: "indexing",
      });
      await session.loadCapabilities();
    });
    expect(
      (
        screen.getByRole("button", {
          name: "Ask in this scope",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    const calls = api.capabilities.mock.calls.length;
    api.capabilities.mockResolvedValue({ find: "ready", ask: "ready" });
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Retry availability" }),
      ),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Ask in this scope",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(api.capabilities.mock.calls.length).toBeGreaterThan(calls);
    expect(
      screen.queryByRole("button", { name: "Retry availability" }),
    ).toBeNull();
    expect(api.ask).not.toHaveBeenCalled();
  });
  it("revalidates unavailable capabilities on browser refocus without restarting Find or Ask", async () => {
    const { session, api } = await setup();
    await act(async () => {
      await session.find(page.intent);
      api.capabilities.mockResolvedValue({
        find: "limited",
        ask: "unavailable",
      });
      await session.loadCapabilities();
    });
    const calls = api.capabilities.mock.calls.length;
    const finds = api.query.mock.calls.length;
    api.capabilities.mockResolvedValue({ find: "ready", ask: "ready" });
    await act(async () => fireEvent.focus(window));
    await waitFor(() =>
      expect(api.capabilities.mock.calls.length).toBeGreaterThan(calls),
    );
    expect(api.query).toHaveBeenCalledTimes(finds);
    expect(api.ask).not.toHaveBeenCalled();
  });
  it("shows immutable numbered same-domain sources and citation controls without executing markup", () => {
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const preview = vi.fn();
    const sources = [1, 2].map((number) => ({
      number,
      bookmarkId: `save-${number}`,
      title: `Source ${number}`,
      domain: "same.example",
      passages: [
        {
          field: "article" as const,
          origin: "pasted_article" as const,
          text: "original",
          ranges: [],
          sourceVersion: "version",
          evidenceToken: `token-${number}`,
        },
      ],
    }));
    act(() =>
      root?.render(
        <SearchV2Answer
          answer={{
            runId: "run",
            query: "idea",
            scope: GLOBAL_SCOPE,
            text: "<script>bad</script> [2]",
            sources,
            phase: "answered",
          }}
          online
          canRetry
          onStop={() => {}}
          onRetry={() => {}}
          onRemove={() => {}}
          onPreview={preview}
        />,
      ),
    );
    act(() =>
      fireEvent.click(
        screen.getByRole("button", { name: "Preview source 2: Source 2" }),
      ),
    );
    expect(preview).toHaveBeenCalledWith(sources[1], sources[1].passages[0]);
    expect(document.querySelector("script")).toBeNull();
    expect(screen.getAllByText("same.example")).toHaveLength(2);
  });
});
