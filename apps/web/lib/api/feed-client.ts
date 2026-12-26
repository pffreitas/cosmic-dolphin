import {
  BookmarksApi,
  DigestsApi,
  FeedApi,
  FeedFeedbackRequest,
  FeedFeedbackResponse,
  FeedResponse,
  FeedScope,
  HomeSection,
  LikeResponse,
} from "@cosmic-dolphin/api-client";

import { configurationFor, getConfiguration } from "@/lib/api/bookmarks-client";

/**
 * Feed feedback, from an item's overflow menu —
 * docs/functional-spec/05-feed.md § Feedback.
 *
 * Failures are **not** swallowed. Everywhere else in this app a bookkeeping
 * write that fails quietly costs a little accuracy; here it costs the reader
 * their belief that the menu does anything. The caller removes the row
 * optimistically, and a rejection here is how it knows to put it back and say
 * so out loud.
 */
export namespace FeedClientAPI {
  async function api(ownerId?: string): Promise<FeedApi> {
    return new FeedApi(await (ownerId ? configurationFor(ownerId) : getConfiguration()));
  }

  export async function send(request: FeedFeedbackRequest, ownerId?: string): Promise<FeedFeedbackResponse> {
    return await (await api(ownerId)).feedFeedback({ feedFeedbackRequest: request });
  }

  /** Home's shelves for a rebuild, with the failure kept for the caller. */
  export async function sections(ownerId: string): Promise<HomeSection[]> {
    return (await (await api(ownerId)).feedSections({ include: "topics" })).sections;
  }

  /**
   * The next page of the feed, with the failure **kept**.
   *
   * `BookmarksClientAPI.feed` answers an error with an empty page, which is
   * right for a first render and wrong here: an empty page and a failed
   * request are indistinguishable to the caller, and one of them needs to put
   * a **Retry** in front of the reader rather than silently ending the scroll.
   *
   * Hand `nextCursor` back verbatim — the cursor carries the ranking session it
   * was produced under, and the set is re-ranked between requests.
   * Without a cursor, reads the first page; an owner binds its credentials.
   */
  export async function page(query: {
    scope: FeedScope;
    cursor?: string;
    limit?: number;
  }, ownerId?: string): Promise<FeedResponse> {
    return await new BookmarksApi(await (ownerId ? configurationFor(ownerId) : getConfiguration())).bookmarksFeed(query);
  }

  /**
   * Home's heart, for a bookmark or a digest, sent as the captured owner.
   * The reply is the server's truth and the caller reconciles to it exactly.
   */
  export async function setLike(
    ownerId: string,
    subject: { type: "bookmark" | "digest"; id: string },
    liked: boolean
  ): Promise<LikeResponse> {
    const configuration = await configurationFor(ownerId);
    if (subject.type === "digest") {
      const digests = new DigestsApi(configuration);
      return liked ? digests.digestsLike({ id: subject.id }) : digests.digestsUnlike({ id: subject.id });
    }
    const bookmarks = new BookmarksApi(configuration);
    return liked ? bookmarks.bookmarksLike({ id: subject.id }) : bookmarks.bookmarksUnlike({ id: subject.id });
  }
}
