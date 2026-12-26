import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

import { needsAccount, RETURN_COOKIE, safeReturnPath } from "../auth-return";

const getUser = vi.fn();
let rotate = false;
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: any) => ({
    auth: {
      getUser: async () => {
        if (rotate) options.cookies.setAll([{ name: "sb-token", value: "fresh", options: { path: "/" } }]);
        return getUser();
      },
    },
  }),
}));

const signedOut = { data: { user: null }, error: { name: "AuthSessionMissingError", status: 400 } };
const signedIn = { data: { user: { id: "reader" } }, error: null };

async function visit(path: string) {
  const { updateSession } = await import("@/utils/supabase/middleware");
  const response = await updateSession(new NextRequest(`https://cosmic.example${path}`));
  const to = response.headers.get("location");
  return { response, to: to && to.replace("https://cosmic.example", "") };
}

describe("where a reader goes after signing in", () => {
  it("keeps a path on this site, with its query", () => {
    expect(safeReturnPath("/s/abc?ref=1#note")).toBe("/s/abc?ref=1#note");
  });

  it.each([
    null, "", "my/library", "//evil.example", "/\\evil.example", "https://evil.example",
    "@evil.example", "/\t/evil.example", "/.//evil.example", "/", "/sign-in", "/sign-up?x=1",
  ])("refuses %j", (value) => {
    expect(safeReturnPath(value)).toBeUndefined();
  });

  it("asks for an account only where the page is empty without one", () => {
    expect(["/my/library", "/explore", "/bookmarks/1"].every(needsAccount)).toBe(true);
    expect(["/", "/search", "/s/abc", "/u/iris", "/mystery", "/sign-in"].some(needsAccount)).toBe(false);
  });
});

describe("opening a page", () => {
  beforeEach(() => {
    rotate = false;
    getUser.mockReset();
  });

  it("sends a signed-out reader to sign in, and remembers the page", async () => {
    getUser.mockResolvedValue(signedOut);
    const first = await visit("/my/library?sort=oldest");
    expect(first.to).toBe("/sign-in?redirect_to=%2Fmy%2Flibrary%3Fsort%3Doldest");

    const second = await visit(first.to!);
    expect(second.to).toBeNull();
    expect(second.response.cookies.get(RETURN_COOKIE)?.value).toBe("/my/library?sort=oldest");
  });

  it("remembers nothing for a path that leaves the site", async () => {
    getUser.mockResolvedValue(signedOut);
    const { response } = await visit("/sign-in?redirect_to=%2F%2Fevil.example");
    expect(response.cookies.get(RETURN_COOKIE)).toBeUndefined();
  });

  it("does not sign a reader out when the auth server is unreachable", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthRetryableFetchError", status: 0 } });
    expect((await visit("/my/library")).to).toBeNull();
  });

  it("carries a renewed session through the redirect to Home", async () => {
    rotate = true;
    getUser.mockResolvedValue(signedIn);
    const { response, to } = await visit("/");
    expect(to).toBe("/my/dashboard");
    expect(response.cookies.get("sb-token")?.value).toBe("fresh");
  });
});
