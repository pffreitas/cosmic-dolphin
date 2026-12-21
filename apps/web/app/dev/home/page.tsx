import { notFound } from "next/navigation";

import { HomeStates } from "./home-states";

/**
 * `/dev/home` — Home's state gallery, alongside `/dev/library`.
 *
 * Home composes patterns rather than inventing them, so its *states* are the
 * thing that needs a surface of its own: every state in the matrix of
 * docs/specs/2026-12-20-home-feed.md §7. Several of them, like the first save
 * and offline, are states a developer with a populated account and a working
 * connection can never see through the real route.
 *
 * Dev-only, the same way `/dev/library` is: `NODE_ENV` is inlined at build
 * time, so a production build compiles this to a `notFound()`.
 */
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Home states · dev",
  robots: { index: false, follow: false },
};

export default function DevHomePage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <HomeStates />;
}
