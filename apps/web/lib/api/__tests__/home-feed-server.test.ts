import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BookmarksAPI } from "../bookmarks";

vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "fictional-reader-token" } } }) } }),
}));
beforeEach(() => { process.env.NEXT_PUBLIC_API_URL = "https://api.test"; });
afterEach(() => vi.unstubAllGlobals());

it("preserves a failed feed response so Home can offer Retry", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "viewer lookup failed" }), { status: 500, headers: { "Content-Type": "application/json" } })));
  const page = await BookmarksAPI.feed();
  expect(page.items).toEqual([]);
  expect(page.error).toBe("We couldn't reach your feed.");
});

it("keeps an acknowledged empty feed distinct from a failure", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: [], computedAt: "2026-11-27T12:00:00.000Z" }), { status: 200, headers: { "Content-Type": "application/json" } })));
  const page = await BookmarksAPI.feed();
  expect(page.items).toEqual([]);
  expect(page.error).toBeUndefined();
});
