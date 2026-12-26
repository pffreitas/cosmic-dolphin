import { isAuthCallback } from "@/lib/auth-link";

/**
 * AuthProvider answers the sign-in callback; it is not a page. Without this the
 * router opens "This page isn't here" over whatever the reader was doing.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!isAuthCallback(path)) return path;
  // An empty path keeps an open app where it is. A closed one still has to start somewhere.
  return initial ? "/" : "";
}
