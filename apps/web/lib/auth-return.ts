/**
 * Where a reader goes after signing in.
 *
 * A signed-out reader who opens a private page, or presses "Save to your
 * library" on a shared one, is sent to `/sign-in?redirect_to=…`. The middleware
 * keeps that path in a short-lived cookie, because it has to survive a failed
 * attempt, the trip to Google and an emailed link, and none of those carry the
 * query string.
 */
export const RETURN_COOKIE = "cd_return_to";
export const RETURN_COOKIE_SECONDS = 30 * 60;
export const SIGNED_IN_HOME = "/my/dashboard";

const BASE = "http://return.invalid";
const PRIVATE_PREFIXES = ["/my", "/explore", "/bookmarks"];

const within = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Pages that are empty without an account. `/search`, `/u` and `/s` ask in place. */
export function needsAccount(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((prefix) => within(pathname, prefix));
}

/** The path when it stays on this site, otherwise undefined. */
export function safeReturnPath(value: string | null | undefined): string | undefined {
  if (!value?.startsWith("/")) return undefined;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return undefined;
  }
  if (url.origin !== BASE || url.pathname.startsWith("//")) return undefined;
  if (url.pathname === "/" || within(url.pathname, "/sign-in") || within(url.pathname, "/sign-up"))
    return undefined;
  return `${url.pathname}${url.search}${url.hash}`;
}
