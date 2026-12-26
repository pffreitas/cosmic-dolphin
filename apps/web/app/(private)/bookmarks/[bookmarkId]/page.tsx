import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BookmarkDetail } from "@/components/bookmark/detail/bookmark-detail";
import { toDetailModel } from "@/components/bookmark/detail/detail-data";
import { BookmarksAPI } from "@/lib/api/bookmarks";

/**
 * `/bookmarks/[bookmarkId]` — the reading surface, owner's side.
 *
 * The composition lives in `components/bookmark/detail/bookmark-detail.tsx`
 * and is shared with `/s/[slug]`; this route's whole job is to fetch, decide
 * whether there is anything to show, and pick the owner's variant.
 *
 * The fourth state — not found — is a real 404 from `not-found.tsx` rather
 * than a panel rendered at 200, because "there is no bookmark" is not a state
 * of a bookmark page. It is deliberately the same answer for a deleted save
 * and for someone else's: telling a stranger that an id exists but is not
 * theirs is telling them something about another person's library.
 */
// One request serves the tab title and the page.
const findBookmark = cache((id: string) => BookmarksAPI.findById(id));

interface PageProps {
  params: Promise<{ bookmarkId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const bookmark = await findBookmark((await params).bookmarkId);
  return {
    title: bookmark?.id
      ? toDetailModel(bookmark, { mode: "owner" }).title
      : "Save not found",
  };
}

export default async function BookmarkDetailPage({ params }: PageProps) {
  const { bookmarkId } = await params;
  const bookmark = await findBookmark(bookmarkId);

  // `notFound()` rather than a rendered panel: the page has to answer 404,
  // not 200 with an apology in it. The copy and the way back to Library live
  // in this route's `not-found.tsx`.
  if (!bookmark?.id) notFound();

  return <BookmarkDetail model={toDetailModel(bookmark, { mode: "owner" })} />;
}
