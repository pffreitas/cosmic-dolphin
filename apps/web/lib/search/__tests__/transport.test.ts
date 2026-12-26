import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchClientAPI } from "@/lib/api/search-client";
import { GLOBAL_SCOPE } from "../intent";
const auth = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/utils/supabase/client", () => ({ createClient: () => ({ auth }) }));
const owner = "10000000-0000-4000-8000-000000000001";
beforeEach(() => {
  vi.unstubAllGlobals();
  process.env.NEXT_PUBLIC_API_URL = "http://fixture.local";
});
describe("generated Search V2 transport boundaries", () => {
  it("rejects owner change while acquiring a token before any fetch", async () => {
    let resolve!: (v: unknown) => void;
    auth.getSession.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    let current = true;
    const pending = SearchClientAPI.query(
      {
        ownerId: owner,
        current: () => current,
        signal: new AbortController().signal,
      },
      { query: "private phrase", scope: GLOBAL_SCOPE },
    );
    current = false;
    resolve({
      data: { session: { user: { id: owner }, access_token: "fixture-token" } },
    });
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("never sends a returned foreign session token", async () => {
    auth.getSession.mockResolvedValue({
      data: {
        session: { user: { id: "foreign" }, access_token: "fixture-token" },
      },
    });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(
      SearchClientAPI.query(
        {
          ownerId: owner,
          current: () => true,
          signal: new AbortController().signal,
        },
        { query: "phrase", scope: GLOBAL_SCOPE },
      ),
    ).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("uses generated POST serialization with no-store, abort and no query in the request URL", async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: owner }, access_token: "fixture-token" } },
    });
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: 2,
          requestId: "id",
          intent: {
            query: "https://private.example/path",
            scope: GLOBAL_SCOPE,
          },
          dateAnchor: "2026-12-04T00:00:00Z",
          ownerRevision: "1",
          policyVersion: "1",
          coverage: {
            literal: "ok",
            semantic: "not_requested",
            status: "complete",
            unembeddedSaves: 0,
          },
          hits: [],
          returnedCount: 0,
          hasMore: false,
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await SearchClientAPI.query(
      { ownerId: owner, current: () => true, signal },
      { query: "https://private.example/path", scope: GLOBAL_SCOPE },
      undefined,
      "literal",
      5,
    );
    expect(fetch.mock.calls[0][0]).toBe("http://fixture.local/search/v2/query");
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    expect(JSON.parse(fetch.mock.calls[0][1].body).intent.query).toBe(
      "https://private.example/path",
    );
  });
});
