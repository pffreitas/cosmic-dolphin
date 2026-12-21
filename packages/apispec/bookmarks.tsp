import "@typespec/http";
import "@typespec/rest";
import "@typespec/openapi3";

using TypeSpec.Http;
namespace CosmicDolphinService;

@doc("A text-only block of the stored article, never the Cosmic brief.")
model BookmarkContentBlock {
    kind: "heading" | "paragraph" | "quote" | "list_item";
    text: string;
}

model PasteBookmarkContentRequest {
    @minLength(200)
    @maxLength(100000)
    text: string;
}

model BookmarkContent {
    @doc("True when the response contains only the opening portion of the stored article to stay within the 500 KB serialized response or 2,000-block limit. Source still records the actual provenance.")
    truncated?: boolean;
    blocks: BookmarkContentBlock[];
    wordCount: int32;
    source: "extracted" | "pasted";
    updatedAt: utcDateTime;
}

enum ProcessingFailureCode {
    auth, blocked, empty, unsupported, unavailable, provider, paywall,
}

@doc("Processing state of AI pipeline for a bookmark")
enum ProcessingStatus {
    idle,
    processing,
    completed,
    failed,
}

@doc("Read-state filter for bookmark library queries")
enum BookmarkReadStatus {
    all,
    unread,
    read,
}

@doc("""
    Library ordering - docs/functional-spec/04-library.md § Ordering.

    `newest` is chronological by `created_at` descending. It is the default and
    must always be one click away: AI organisation is an overlay on that order,
    never a replacement for it.
    """)
enum BookmarkSort {
    newest,
    oldest,
    recently_read,
    longest_unread,
}

@doc("""
    Which slice of the library a query is about - the Library rail's rows,
    docs/functional-spec/04-library.md § Collections.

    `all` is every non-archived save. `inbox` narrows that to the ones nothing
    has filed yet (`collection_id IS NULL`). `archive` is the only scope that
    returns `is_archived = true` rows, which is what makes archiving a way out
    of the list rather than a delete.
    """)
enum BookmarkScope {
    all,
    inbox,
    archive,
}

@doc("Durable processing timeline status for runs, phases, and turns")
enum BookmarkProcessingTimelineStatus {
    running,
    completed,
    failed,
}

@doc("Processing timeline span kind")
enum BookmarkProcessingEventKind {
    run,
    phase,
    turn,
}

@doc("The pipeline's phases, in order - docs/functional-spec/03-ai-pipeline.md. Sequential, each independently retryable. `fetch` through `file` are surfaced in the UI as a five-line checklist; `embed` runs silently because it has no user-legible output.")
enum BookmarkProcessingPhase {
    fetch,
    extract,
    summarise,
    tag,
    file,
    embed,
}

model Bookmark {
    @doc("Owner-only private note, omitted from public and followed serializers.")
    userNote?: string | null;
    @doc("Owner-only snooze expiry; null means No rush.")
    laterUntil?: utcDateTime | null;
    @doc("Original capture entry; null for previous clients.")
    captureSource?: CaptureSource | null;
    @doc("Original capture platform.")
    capturePlatform?: CapturePlatform | null;
    @doc("Time the capture was saved durably on its device.")
    captureQueuedAt?: utcDateTime | null;
    id: string;
    sourceUrl: string;
    createdAt: utcDateTime;
    updatedAt: utcDateTime;
    collectionId?: string;
    collectionPath?: CollectionPathItem[];
    title?: string;
    isArchived?: boolean;
    isFavorite?: boolean;
    cosmicImages?: BookmarkImage[];
    cosmicLinks?: BookmarkLink[];
    cosmicSummary?: string;
    cosmicBriefSummary?: string;

    @doc("The full brief's key points - 2-5 findings of at most 140 characters, parsed out of `cosmicSummary` once by the pipeline. Rendered with a dot marker, never numbered.")
    cosmicKeyPoints?: string[];

    cosmicTags?: string[];
    metadata?: BookmarkMetadata;
    userId: string;
    isPrivateLink?: boolean;
    likeCount?: int32;
    isLikedByCurrentUser?: boolean;

    @doc("Live comments on this bookmark, tombstones excluded. Denormalised and maintained by trigger — the feed reads it on every item.")
    commentCount?: int32;

    @doc("""
        Reshare provenance: the bookmark this one was saved from, when the save
        came from someone else's. Absent on a save made from a URL.

        It goes null rather than dangling when the original is deleted, so a
        provenance row must degrade to the domain alone rather than assume the
        original is still there.
        """)
    savedFromBookmarkId?: string;

    isPublic?: boolean;
    shareSlug?: string;
    readAt?: utcDateTime;
    isRead?: boolean;
    processingFailureCode?: ProcessingFailureCode | null;
    processingStatus?: ProcessingStatus;
    processingStartedAt?: utcDateTime;
    processingCompletedAt?: utcDateTime;
    processingError?: string;
}

@doc("Public bookmark view. Private capture intent is never part of this contract.")
model PublicBookmark is OmitProperties<Bookmark, "userNote" | "laterUntil" | "captureSource" | "capturePlatform" | "captureQueuedAt" | "processingFailureCode" | "processingError" | "processingStartedAt" | "processingCompletedAt">;

model BookmarkImage {
    url: string;
    title: string;
    description: string;
}

model BookmarkLink {
    url: string;
    relevance: string;
}

model OpenGraphMetadata {
    favicon?: string;
    title?: string;
    description?: string;
    image?: string;
    url?: string;
    site_name?: string;
    type?: string;
    locale?: string;
    article_author?: string;
    article_published_time?: string;
    article_modified_time?: string;
    article_section?: string;
    article_tag?: string[];
}

model BookmarkMetadata {
    openGraph?: OpenGraphMetadata;
    wordCount?: int32;
    readingTime?: int32;

    @doc("The URL exactly as the user pasted it, before normalisation. `sourceUrl` holds the normalised form.")
    originalUrl?: string;
}

enum CaptureSource { ios_share_extension, android_share, save_sheet, clipboard }
enum CapturePlatform { ios, android, web, `unknown` }

model CreateBookmarkRequest {
    @doc("Optional private note, independent of the private-link description.")
    @maxLength(500)
    user_note?: string;
    @doc("Future snooze expiry within 60 days; null means No rush.")
    later_until?: utcDateTime | null;
    @doc("Capture entry used by this save; omission remains NULL for previous clients.")
    capture_source?: CaptureSource;
    @doc("Capture platform; omission is stored as unknown.")
    capture_platform?: CapturePlatform;
    @doc("Original device queue timestamp, preserved on replay.")
    queued_at?: utcDateTime;
    @doc("The source URL to bookmark")
    source_url: string;

    @doc("Optional collection ID to add the bookmark to. A UUID. Must be the ID of a collection the caller owns; anything else is a 404.")
    collection_id?: string;

    @doc("Optional title for the bookmark. Trimmed; at most 300 characters.")
    @maxLength(300)
    title?: string;

    @doc("Optional description for the bookmark. At most 2000 characters.")
    @maxLength(2000)
    description?: string;

    @doc("Optional tags for the bookmark. At most 50, each trimmed, not blank and at most 64 characters.")
    @maxItems(50)
    tags?: string[];

    @doc("Whether this is a private link that cannot be scraped")
    is_private_link?: boolean;
}

model CreateBookmarkResponse {
    bookmark: Bookmark;
    message: string;

    @doc("The user already had this URL. The bookmark returned is the existing one — nothing was created and nothing was re-queued. A duplicate paste is not an error.")
    alreadySaved?: boolean;
}

model GetBookmarksQuery {
    @doc("Filter bookmarks by collection ID")
    @query
    collection_id?: string;

    @doc("Maximum number of bookmarks to return")
    @query
    limit?: int32 = 50;

    @doc("Number of bookmarks to skip")
    @query
    offset?: int32 = 0;

    @doc("Filter bookmarks by read state")
    @query
    read_status?: BookmarkReadStatus = BookmarkReadStatus.all;

    @doc("Which rail row this is. Ignored when `collection_id` names a collection.")
    @query
    scope?: BookmarkScope = BookmarkScope.all;

    @doc("Ordering. Chronological `newest` is the default.")
    @query
    sort?: BookmarkSort = BookmarkSort.newest;

    @doc("""
        Opaque keyset cursor taken verbatim from the previous page's
        `nextCursor`. Present, it wins over `offset` - a library is written to
        while it is being paged, and an offset silently duplicates and skips.
        A cursor produced under a different `sort` is rejected with 400.
        """)
    @query
    cursor?: string;
}

model GetBookmarksResponse {
    bookmarks: Bookmark[];

    @doc("Cursor for the next page. Absent when this page is the last one.")
    nextCursor?: string;
}

@doc("""
    Which slice of the Home feed a request is about -
    docs/functional-spec/05-feed.md § Scopes.

    `for_you` is the default and the only one that mixes sources: own unread
    saves, saves from followed users, and AI digests, ranked. `following` is
    the same ranking over followed saves alone. `unread` is the user's own
    unread saves in reverse chronological order with **no ranking at all** —
    which is what makes it the place an item the ranker has stopped serving is
    still reachable.
    """)
enum FeedScope {
    for_you,
    following,
    unread,
}

@doc("""
    What a feed item *is* - docs/functional-spec/05-feed.md § Item types.

    `pending` is a save still being processed. It is pinned to the top of the
    feed regardless of score, because the user just created it and expects to
    see it. `digest` is an AI-authored grouping of the user's own saves; it
    carries a `digest` payload instead of a `bookmark`, and the ranker spaces
    it at one per eight items, three per session.
    """)
enum FeedItemType {
    own_save,
    followed_save,
    reshare,
    digest,
    pending,
}

@doc("""
    One signal's contribution to one item's score. Debugging only - present
    outside production, absent in it. Never the source of the reason string:
    `rankingReason` is written by the ranker, which is the only thing that
    knows what it actually weighted.
    """)
model RankingSignal {
    @doc("`topic_affinity`, `source_affinity`, `recency`, `social_proof`, `effort_fit`, `novelty`.")
    name: string;

    @doc("The configured weight, from the ranking configuration row for this environment.")
    weight: float32;

    @doc("The signal's own value for this item, normalised to 0..1.")
    value: float32;

    @doc("`weight * value` - what actually moved this item.")
    contribution: float32;
}

@doc("""
    The person a feed item reached the viewer through — everything the
    provenance row draws, and nothing else.

    Deliberately **not** `PublicProfile`. A page of 20 items can carry 20
    distinct authors, and a `PublicProfile` carries four counts that cost a
    query each; 80 count queries to render a name and a 22px avatar is not a
    trade worth making. The handle is here, so the profile — counts and all —
    is one link away at `GET /users/{handle}`.
    """)
model FeedActor {
    id: string;
    handle: string;
    name?: string;
    pictureUrl?: string;
}

@doc("""
    The copy that leads a Home card: a short headline and one opening sentence,
    generated from the save's source. Both halves are always present.
    """)
model HomeLead {
    @doc("The generated headline, or the owner's own title when they renamed the save.")
    headline: string;

    @doc("One sentence that adds a detail the headline leaves out.")
    opener: string;
}

@doc("""
    One row of the Home feed - docs/functional-spec/05-feed.md.

    `rankingReason` is generated **server-side** from the top two contributing
    signals and is never synthesised on the client: the client cannot know what
    the ranker weighted, and a plausible-sounding wrong answer is worse than
    none. It is absent on `pending`, which is pinned rather than ranked.
    """)
model FeedItem {
    type: FeedItemType;

    @doc("The bookmark, on every type except `digest`.")
    bookmark?: Bookmark;

    @doc("""
        The digest, on `digest` items and nothing else — it is exactly the
        field `bookmark` is absent for.

        It arrives complete, sources included, because the `Built from`
        provenance row is not optional decoration: an AI output that cannot
        name what it was built from does not get rendered
        (docs/functional-spec/05-feed.md § Digests).
        """)
    digest?: Digest;

    @doc("Who this reached the user through - the saver, or the resharer. Absent on the user's own saves.")
    actor?: FeedActor;

    @doc("\"Why this appeared\", in one sentence of plain second-person language.")
    rankingReason?: string;

    @doc("Per-signal breakdown. Omitted in production responses.")
    signals?: RankingSignal[];

    @doc("""
        The generated copy for this card. Only `GET /bookmarks/feed` and
        `GET /feed/sections` send it, never Explore. Absent when the save has
        no generated pair, is not completed, failed, or is a private link. The
        client then shows the stored title and the brief or description
        preview.
        """)
    lead?: HomeLead;

    @doc("""
        The hero image, an absolute `https:` URL. Sent by the same two routes
        as `lead`, and only when the source has one unambiguous lead image.
        Absent means a text-only card. The client never picks another image.
        """)
    image?: string;
}

model FeedResponse {
    items: FeedItem[];

    @doc("""
        Opaque cursor for the next page. Absent when this page is the last one.

        It carries the ranking session it was produced under, not a position in
        a list: the candidate set is re-ranked between requests, so an offset
        would duplicate and skip.
        """)
    nextCursor?: string;

    @doc("When this ranking was computed. Drives Home's \"Updated n min ago\".")
    computedAt: utcDateTime;
}

model GetFeedQuery {
    @doc("Which slice. Defaults to `for_you`.")
    @query
    scope?: FeedScope = FeedScope.for_you;

    @doc("Opaque cursor taken verbatim from the previous page's `nextCursor`. A cursor produced under a different `scope` is rejected with 400.")
    @query
    cursor?: string;

    @doc("Page size. 20 is the product default; 50 is the ceiling.")
    @query
    limit?: int32 = 20;
}

@doc("Non-archived bookmarks filed in one collection.")
model BookmarkCollectionCount {
    collectionId: string;
    count: int32;
}

@doc("""
    The counts the Library rail renders beside its rows. One query rather than
    one request per node - the rail has as many rows as the user has
    collections, and a count per row would be a request per row.
    """)
model BookmarkLibraryCounts {
    @doc("Every non-archived bookmark - the `All saves` row.")
    all: int32;

    @doc("Non-archived with `collection_id IS NULL` - the `Inbox` row.")
    inbox: int32;

    @doc("Non-archived with `read_at IS NULL` - the `Read later` row.")
    unread: int32;

    @doc("`is_archived = true` - the `Archive` row.")
    archived: int32;

    @doc("Per-collection counts. A collection holding nothing is absent, not zero.")
    collections: BookmarkCollectionCount[];
}

@doc("""
    Partial update of a bookmark. Every field is optional and an absent field is
    left alone.

    Where the bookmark is filed is deliberately not here: moving a bookmark is
    `PATCH /bookmarks/{id}/collection`, which writes `filing_source` in the same
    statement as the move.
    """)
model UpdateBookmarkRequest {
    @doc("Private note. Omit to preserve; null clears.")
    @maxLength(500)
    userNote?: string | null;
    @doc("Future snooze expiry within 60 days. Omit to preserve; null clears.")
    laterUntil?: utcDateTime | null;
    title?: string;

    @doc("Archive or restore. Archiving keeps the bookmark searchable and is reversible; it is never a delete.")
    isArchived?: boolean;

    @doc("The complete tag list after the edit, not a delta - so an undo can restore exactly what was there.")
    tags?: string[];

    @doc("""
        The reader's own summary, in markdown, written into the same field the
        pipeline would have filled.

        The detail page offers this on a **private link**: a page behind auth
        that the fetcher could not read has no AI summary and never will, and
        the alternative to letting the user write one is a permanently empty
        reader. One field rather than two because there is only ever one
        summary on a bookmark - a private link's pipeline does not write this
        field, so there is nothing to collide with.
        """)
    cosmicSummary?: string;
}

model SearchBookmarksQuery {
    @doc("Search query string")
    @query
    query: string;

    @doc("Maximum number of bookmarks to return")
    @query
    limit?: int32 = 50;

    @doc("Number of bookmarks to skip")
    @query
    offset?: int32 = 0;
}

model SearchBookmarksResponse {
    bookmarks: Bookmark[];
    total?: int32;
}

model LikeResponse {
    likeCount: int32;
    isLikedByCurrentUser: boolean;
}

model ShareBookmarkResponse {
    isPublic: boolean;
    shareUrl: string;
}

model BookmarkProcessingRun {
    id: string;
    bookmarkId: string;
    userId: string;
    status: BookmarkProcessingTimelineStatus;
    startedAt: utcDateTime;
    endedAt?: utcDateTime;
    durationMs?: int64;
    inputTokens: int32;
    outputTokens: int32;
    totalTokens: int32;
    reasoningTokens: int32;
    cachedInputTokens: int32;
    costUsd?: string;
    error?: string;
    createdAt: utcDateTime;
    updatedAt: utcDateTime;
}

model BookmarkProcessingEvent {
    id: string;
    runId: string;
    parentEventId?: string;
    kind: BookmarkProcessingEventKind;

    @doc("One of `BookmarkProcessingPhase` for a phase or turn span. Absent on the run span and on bookkeeping that was never a user-facing phase.")
    phase?: string;

    name: string;
    status: BookmarkProcessingTimelineStatus;
    sequence: int32;
    startedAt: utcDateTime;
    endedAt?: utcDateTime;
    durationMs?: int64;
    modelId?: string;
    inputTokens: int32;
    outputTokens: int32;
    totalTokens: int32;
    reasoningTokens: int32;
    cachedInputTokens: int32;
    costUsd?: string;
    providerMetadata?: Record<unknown>;
    metadata?: Record<unknown>;
    error?: string;
    createdAt: utcDateTime;
    updatedAt: utcDateTime;
}

model BookmarkProcessingTimelineResponse {
    bookmark: Bookmark;
    run?: BookmarkProcessingRun;
    events: BookmarkProcessingEvent[];
    pollAfterMs: int32;
}

model ReprocessBookmarkRequest {
    @doc("Run only this phase. Absent reprocesses the whole pipeline.")
    phase?: BookmarkProcessingPhase;
}

model ReprocessBookmarkResponse {
    bookmark: Bookmark;
    @doc("`Reprocessing this bookmark` or `Retrying <phase>` when a run was queued; `Already processing` when the bookmark was already processing, in which case nothing was queued.")
    message: string;
}

model PreviewMetadata {
    title?: string;
    description?: string;
    image?: string;
    favicon?: string;
    siteName?: string;
    url: string;
}

model PreviewRequest {
    @doc("The URL to preview")
    url: string;
}

model PreviewResponse {
    metadata: PreviewMetadata;
    @doc("Whether the link is eligible for background content processing. Temporary blocks or rendering requirements remain eligible; confirmed authentication and permanent extraction failures return false. A preview does not start paid extraction or transcription jobs.")
    scrapable: boolean;
}

model DeleteBookmarkResponse {
    message: string;
}

model BookmarkError {
    error: string;
}

@route("/bookmarks")
@tag("Bookmarks")
interface Bookmarks {
    @doc("""
        Create a new bookmark.

        The URL is normalised before anything else (lowercased scheme and host,
        trailing slash stripped, `utm_*`/`fbclid`/`gclid`/`ref`/`mc_cid`
        dropped); the normalised form is stored in `sourceUrl` and the paste is
        preserved in `metadata.originalUrl`.

        If the caller already has that normalised URL, this returns 200 with
        `alreadySaved: true` and the existing bookmark — a duplicate paste is
        not an error and never a 409.

        The handler writes the row and enqueues; fetching, extraction,
        summarising, tagging and filing all happen in the worker. Nothing is
        awaited that touches the network or a model.
        """)
    @useAuth(BearerAuth)
    @post
    create(@body request: CreateBookmarkRequest):
        | {
              @statusCode statusCode: 201;
              @body body: BookmarkCreateResponse;
          }
        | {
              @doc("Already in the caller's library. `alreadySaved` is true.")
              @statusCode
              statusCode: 200;

              @body body: BookmarkCreateResponse;
          }
        | {
              @doc("Malformed URL, a private link with no description, a `collection_id` that is not a UUID, or a title, description or tag over its limit.")
              @statusCode
              statusCode: 400;

              @body body: BookmarkError;
          }
        | {
              @doc("`collection_id` names a collection that does not exist or belongs to someone else. Nothing is created or queued.")
              @statusCode
              statusCode: 404;

              @body body: BookmarkError;
          }
        | {
              @doc("Save rate limit exceeded. Carries `Retry-After`, in seconds.")
              @statusCode
              statusCode: 429;

              @header("Retry-After") retryAfter?: int32;

              @body body: BookmarkError;
          }
        | {
              @statusCode statusCode: 500;
              @body body: BookmarkError;
          };

    @doc("""
        Get the caller's bookmarks.

        Ordered by `sort`, which defaults to `newest` - chronological, the order
        the Library falls back to and the one every other ordering is an overlay
        on.

        Paging is keyset: read `nextCursor` off the response and hand it back as
        `cursor`. `offset` remains for callers that have not moved over, but it
        is not safe on a list being written to while it is paged.
        """)
    @useAuth(BearerAuth)
    @get
    list(...GetBookmarksQuery): GetBookmarksResponse | {
        @doc("Unknown `sort`, `scope` or `read_status`, or a cursor that does not belong to this `sort`.")
        @statusCode
        statusCode: 400;

        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("The counts beside every row of the Library rail, in one query.")
    @useAuth(BearerAuth)
    @get
    @route("/counts")
    counts(): BookmarkLibraryCounts | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("""
        The ranked Home feed — docs/functional-spec/05-feed.md.

        Not a bookmark list. Each row is a `FeedItem` that says what it is, who
        it came through, and — in one sentence the server wrote — why it is
        here.

        **Cursor-based, never offset.** The candidate set is re-ranked between
        requests; an offset into a list that has been reordered duplicates some
        items and skips others. Hand `nextCursor` back verbatim.

        The ranking's head is cached per user for five minutes, which is what
        `computedAt` reports. Bookmarks saved after that point bypass the cache
        and are prepended, so a save the user just made is on the first page
        whatever the cache says.
        """)
    @useAuth(BearerAuth)
    @get
    @route("/feed")
    feed(...GetFeedQuery): FeedResponse | {
        @doc("Unknown `scope`, a `limit` out of range, or a cursor that does not belong to this `scope`.")
        @statusCode
        statusCode: 400;

        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Get a bookmark by ID")
    @useAuth(BearerAuth)
    @get
    findById(@path id: string): Bookmark | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Get complete stored article text for its owner. Missing, private and incomplete content all return 404.")
    @useAuth(BearerAuth)
    @get
    @route("/{id}/content")
    getContent(@path id: string): BookmarkContent | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Store owner-supplied article text and enqueue a full reprocess, in one transaction. Answers 409 and stores nothing when the bookmark is private (`Private links cannot accept article text`) or is still processing (`Still processing. Try again when it finishes.`).")
    @useAuth(BearerAuth)
    @put
    @route("/{id}/content")
    putContent(@path id: string, @body request: PasteBookmarkContentRequest): ReprocessBookmarkResponse | {
        @statusCode statusCode: 400;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 409;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Get the durable processing timeline for a bookmark")
    @useAuth(BearerAuth)
    @get
    @route("/{id}/processing-timeline")
    getProcessingTimeline(@path id: string): BookmarkProcessingTimelineResponse | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Start a fresh processing run for a bookmark, optionally scoped to one phase. Appends to the existing timeline rather than replacing it, so the run the user already watched stays on screen. Also the **Summarise now** action on a bookmark left `idle` by the daily processing budget: an explicit request is never refused for budget. A bookmark that is already `processing` is left alone: the answer is 202 with the current bookmark and the message `Already processing`, and nothing is queued.")
    @useAuth(BearerAuth)
    @post
    @route("/{id}/reprocess")
    reprocess(@path id: string, @body request: ReprocessBookmarkRequest):
        | {
              @statusCode statusCode: 202;
              @body body: ReprocessBookmarkResponse;
          }
        | {
              @doc("Unknown phase.")
              @statusCode
              statusCode: 400;

              @body body: BookmarkError;
          }
        | {
              @statusCode statusCode: 404;
              @body body: BookmarkError;
          }
        | {
              @doc("Reprocess rate limit exceeded. Carries `Retry-After`, in seconds.")
              @statusCode
              statusCode: 429;

              @header("Retry-After") retryAfter?: int32;

              @body body: BookmarkError;
          }
        | {
              @statusCode statusCode: 500;
              @body body: BookmarkError;
          };

    @doc("""
        Reshare a bookmark into the caller's own library — the feed's **Save**
        action, docs/functional-spec/06-social.md § Reshare.

        The new bookmark is the caller's: it inherits only the source URL and
        carries `savedFromBookmarkId` pointing at the original. Nothing else
        travels. The pipeline runs again for the new owner, so the summary,
        tags and filing are theirs and not the original saver's, and the
        comment thread stays on the original — a reshare starts at zero.

        Because it inherits the URL it meets the same per-user uniqueness
        constraint `POST /bookmarks` does: resharing something already in the
        library returns 200 with `alreadySaved: true` and the row the caller
        already has. Nothing is created and nothing is re-queued.

        404 covers "no such bookmark", "not public", and "blocked in either
        direction" alike — the same refusal the social routes make, for the
        same reason.
        """)
    @useAuth(BearerAuth)
    @post
    @route("/{id}/reshare")
    reshare(@path id: string):
        | {
              @statusCode statusCode: 201;
              @body body: CreateBookmarkResponse;
          }
        | {
              @doc("Already in the caller's library. `alreadySaved` is true.")
              @statusCode
              statusCode: 200;

              @body body: CreateBookmarkResponse;
          }
        | {
              @doc("No such bookmark, not public, or blocked.")
              @statusCode
              statusCode: 404;

              @body body: BookmarkError;
          }
        | {
              @doc("Save rate limit exceeded — a reshare is a save. Carries `Retry-After`, in seconds.")
              @statusCode
              statusCode: 429;

              @header("Retry-After") retryAfter?: int32;

              @body body: BookmarkError;
          }
        | {
              @statusCode statusCode: 500;
              @body body: BookmarkError;
          };

    @doc("""
        Update a bookmark's title, tags, or archived flag.

        This is what the Library's bulk bar writes through for **Archive** and
        **Add tag**. It takes the whole tag list rather than a delta so the
        8-second undo can put back exactly what was there.
        """)
    @useAuth(BearerAuth)
    @patch
    update(@path id: string, @body request: UpdateBookmarkRequest): Bookmark | {
        @doc("Malformed body - a blank tag, or nothing to change.")
        @statusCode
        statusCode: 400;

        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Delete a bookmark and all associated data")
    @useAuth(BearerAuth)
    @delete
    remove(@path id: string): DeleteBookmarkResponse | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
          };

    @doc("Mark a bookmark as read")
    @useAuth(BearerAuth)
    @put
    @route("/{id}/read")
    markRead(@path id: string): Bookmark | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Mark a bookmark as unread")
    @useAuth(BearerAuth)
    @delete
    @route("/{id}/read")
    markUnread(@path id: string): Bookmark | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("""
        Move a bookmark into a collection, or to Inbox with `collectionId: null`.

        This is the override endpoint. It sets `filing_source = 'user'` in the
        same statement as the move, so the pipeline's `file` phase will never
        touch this bookmark again. A refile the pipeline can undo on its next
        run is worse than no refile at all.
        """)
    @useAuth(BearerAuth)
    @patch
    @route("/{id}/collection")
    refile(@path id: string, @body request: RefileBookmarkRequest): Bookmark | {
        @doc("The named collection is not the caller's.")
        @statusCode
        statusCode: 404;

        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Search bookmarks")
    @useAuth(BearerAuth)
    @get
    @route("/search")
    search(...SearchBookmarksQuery): SearchBookmarksResponse | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Like a bookmark")
    @useAuth(BearerAuth)
    @put
    @route("/{id}/like")
    like(@path id: string): LikeResponse | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Unlike a bookmark")
    @useAuth(BearerAuth)
    @delete
    @route("/{id}/like")
    unlike(@path id: string): LikeResponse | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Share a bookmark (make it public)")
    @useAuth(BearerAuth)
    @put
    @route("/{id}/share")
    share(@path id: string): ShareBookmarkResponse | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Unshare a bookmark (make it private)")
    @useAuth(BearerAuth)
    @delete
    @route("/{id}/share")
    unshare(@path id: string): ShareBookmarkResponse | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };

    @doc("Preview a URL and get metadata without saving")
    @useAuth(BearerAuth)
    @post
    @route("/preview")
    preview(@body request: PreviewRequest): PreviewResponse | {
        @statusCode statusCode: 400;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };
}

@route("/bookmarks/shared")
@tag("SharedBookmarks")
interface SharedBookmarks {
    @doc("Get a publicly shared bookmark by its share slug")
    @get
    findBySlug(@path slug: string): PublicBookmark | {
        @statusCode statusCode: 404;
        @body body: BookmarkError;
    } | {
        @statusCode statusCode: 500;
        @body body: BookmarkError;
    };
}
