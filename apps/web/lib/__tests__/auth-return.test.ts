import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

import { needsAccount, RETURN_COOKIE, safeReturnPath } from "../auth-return";

const getUser = vi.fn();
const exchangeCodeForSession = vi.fn();
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
  }),
}));
let rotate = false;
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: any) => ({
    auth: {
      exchangeCodeForSession,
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

describe("coming back from Google or an emailed link", () => {
  async function comeBack(query: string) {
    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request(`https://cosmic.example/auth/callback${query}`));
    const to = new URL(response.headers.get("location")!);
    return { response, to, path: to.pathname + to.search };
  }

  beforeEach(() => {
    jar.clear();
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "");
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("opens the page that was asked for, once", async () => {
    jar.set(RETURN_COOKIE, "/bookmarks/1");
    const { response, path } = await comeBack("?code=ok");
    expect(path).toBe("/bookmarks/1");
    expect(response.headers.get("set-cookie")).toContain(`${RETURN_COOKIE}=;`);
  });

  it("opens Home when nothing was asked for, or it leaves the site", async () => {
    expect((await comeBack("?code=ok")).path).toBe("/my/dashboard");
    const { to } = await comeBack("?code=ok&redirect_to=@evil.example");
    expect(to.host + to.pathname).toBe("cosmic.example/my/dashboard");
  });

  it("keeps the page waiting while a password is reset", async () => {
    jar.set(RETURN_COOKIE, "/my/library");
    const { response, path } = await comeBack("?code=ok&redirect_to=/protected/reset-password");
    expect(path).toBe("/protected/reset-password");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("says a dead link is dead, and keeps where it was going", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
    const { to } = await comeBack("?code=old&redirect_to=/protected/reset-password");
    expect(to.pathname).toBe("/sign-in");
    expect(to.searchParams.get("error")).toMatch(/link didn't work/);
    expect(to.searchParams.get("redirect_to")).toBe("/protected/reset-password");
  });
});
