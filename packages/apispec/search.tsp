import "@typespec/http";
import "@typespec/rest";
import "@typespec/openapi3";

using TypeSpec.Http;
namespace CosmicDolphinService;

@doc("""
    How a result earned its place in the list.

    `keyword` — the query's words are literally in the save. `semantic` — the
    save was reached only through vector similarity, so nothing the reader
    typed appears in it. The distinction is carried to the client because a
    row with no visible match has to explain itself: `/search` renders a
    `Related` tag on the semantic ones (docs/design-system/pages.md § Search).
    """)
enum SearchMatchKind {
    keyword,
    semantic,
}

@doc("Read-state filter for search. Mirrors `BookmarkReadStatus`.")
enum SearchReadStatus {
    all,
    unread,
    read,
}

@doc("""
    How far back a search looks, by the save's own `createdAt`.

    A coarse range rather than a pair of dates: the question a reader actually
    asks of their own library is "recently" or "ever", and two date pickers
    buy precision nobody uses at the price of a form.
    """)
enum SearchDateRange {
    any,
    week,
    month,
    year,
}

model HybridSearchResultItem {
    bookmark: Bookmark;
    score: float64;
    matchedChunks: string[];

    @doc("Whether this row was matched literally or only by similarity.")
    match: SearchMatchKind;
}

model HybridSearchResponse {
    results: HybridSearchResultItem[];
}

model SearchAskRequest {
    @doc("The search query / question")
    query: string;
}

@doc("""
    One bookmark an answer was built from.

    Rule 8: no AI output ships without naming its sources, and a source that is
    not a link is not provenance — `bookmarkId` is what makes each one
    clickable. An answer with an empty `sources` array is not an answer and the
    server does not stream one.
    """)
model SearchAnswerSource {
    bookmarkId: string;
    title: string;

    @doc("Bare host — `every.to`, not `https://every.to/`.")
    domain: string;

    faviconUrl?: string;
}

@doc("""
    One frame of the `/search/ask` stream.

    The stream is SSE and the `event:` name carries the discriminator:

      `sources` — always first, and always before any `chunk`. Empty means the
                  query matched nothing, and no `chunk` follows it.
      `chunk`   — a fragment of the answer, in order.
      `done`    — the stream is complete.
      `error`   — the run failed; nothing more follows.

    Modelled rather than left as an opaque `string` so `SearchAnswerSource`
    reaches the generated client, which is where the "an answer names its
    sources" rule has to be typed for a client to be able to honour it.
    """)
model SearchAskEvent {
    @doc("`results` | `sources` | `chunk` | `done` | `error`")
    event: string;

    @doc("Present on `sources`. Empty means nothing was found and no answer follows.")
    sources?: SearchAnswerSource[];

    @doc("Present on `chunk`.")
    text?: string;

    @doc("Present on `error`.")
    error?: string;

    results?: HybridSearchResultItem[];
}

model SearchScopeV2 {
    @format("uuid") collectionId?: string;
    tag?: string;
    readStatus: "all" | "read" | "unread";
    dateRange: "any" | "week" | "month" | "year";
    archive: "all" | "active" | "archived";
}

model SearchIntentV2 { query: string; scope: SearchScopeV2; }
model SearchQueryRequestV2 {
    intent: SearchIntentV2;
    limit?: int32;
    cursor?: string;
    mode: "hybrid" | "literal" = "hybrid";
}
model SearchCoverageV2 {
    literal: "ok" | "failed";
    semantic: "ok" | "failed" | "not_requested" | "unavailable";
    unembeddedSaves: int32;
    status: "complete" | "limited";
}
model SearchRangeV2 { start: int32; end: int32; }
model SearchEvidenceV2 {
    field: "title" | "url" | "tags" | "description" | "note" | "private_description" | "generated_summary" | "article" | "content";
    origin: "metadata" | "owner_text" | "generated" | "extracted_article" | "pasted_article" | "stored_content";
    text: string;
    ranges: SearchRangeV2[];
    @format("uuid") sourceVersion?: string;
    evidenceToken: string;
}
model SearchCollectionPathV2 { @format("uuid") id: string; name: string; }
model SearchHitV2 {
    @format("uuid") bookmarkId: string;
    title: string;
    sourceUrl: string;
    domain: string;
    @format("date-time") savedAt: string;
    @format("date-time") updatedAt: string;
    collectionPath: SearchCollectionPathV2[];
    tags: string[];
    isRead: boolean;
    isArchived: boolean;
    isPrivateLink: boolean;
    processingStatus: "idle" | "processing" | "completed" | "failed";
    readingTimeMinutes?: int32;
    match: "literal" | "related";
    evidence: SearchEvidenceV2;
    displayTruncated: string[];
}
model SearchPageV2 {
    version: 2;
    @format("uuid") requestId: string;
    intent: SearchIntentV2;
    @format("date-time") dateAnchor: string;
    @pattern("^[0-9]+$") ownerRevision: string;
    policyVersion: string;
    coverage: SearchCoverageV2;
    hits: SearchHitV2[];
    returnedCount: int32;
    hasMore: boolean;
    nextCursor?: string;
}
model SearchFacetItemV2 { id: string; label: string; path?: string[]; }
model SearchFacetPageV2 {
    kind: "collections" | "tags";
    @pattern("^[0-9]+$") ownerRevision: string;
    items: SearchFacetItemV2[];
    hasMore: boolean;
    nextCursor?: string;
}
model SearchLimitsV2 {
    queryCodePoints: int32; queryBytes: int32;
    defaultPageSize: int32; maxPageSize: int32;
    pageBytes: int32; cursorBytes: int32;
    askSeconds: int32; askOutputTokens: int32;
    askContextCodePoints: int32; maxSources: int32; maxPassagesPerSource: int32;
}
model SearchCapabilitiesV2 {
    version: 2;
    find: "ready" | "limited" | "unavailable";
    ask: "ready" | "unavailable";
    reason?: "indexing" | "calibration" | "disabled" | "dependency";
    policyVersion: string;
    indexVersion: 1;
    limits: SearchLimitsV2;
}
model SearchEvidenceResponseV2 {
    @format("uuid") bookmarkId: string;
    title: string; domain: string; evidence: SearchEvidenceV2;
}
model SearchErrorV2 {
    code: string;
    @format("uuid") requestId: string;
    retryable: boolean;
    retryAfterSeconds?: int32;
}
model SearchAskRequestV2 {
    intent: SearchIntentV2;
    @format("uuid") runId: string;
    @format("date-time") dateAnchor: string;
    @pattern("^[0-9]+$") ownerRevision: string;
}
model SearchAskSourceV2 {
    number: int32;
    @format("uuid") bookmarkId: string;
    title: string; domain: string; passages: SearchEvidenceV2[];
}
model SearchAskFrameV2 { @format("uuid") runId: string; sequence: int32; }
model SearchAskStartV2 extends SearchAskFrameV2 {
    event: "start"; intent: SearchIntentV2;
    @format("date-time") dateAnchor: string;
    @pattern("^[0-9]+$") ownerRevision: string;
    policyVersion: string; coverage: SearchCoverageV2;
}
model SearchAskSourcesV2 extends SearchAskFrameV2 { event: "sources"; sources: SearchAskSourceV2[]; }
model SearchAskDeltaV2 extends SearchAskFrameV2 { event: "delta"; text: string; }
model SearchAskDoneV2 extends SearchAskFrameV2 {
    event: "done"; outcome: "answered" | "abstained";
    reason?: "no_sources" | "insufficient_evidence";
    usedSourceNumbers: int32[]; outputTokens?: int32;
}
model SearchAskErrorV2 extends SearchAskFrameV2 {
    event: "error"; code: string; usedSourceNumbers: int32[]; outputTokens?: int32;
}
@discriminator("event")
@TypeSpec.OpenAPI.oneOf
union SearchAskEventV2 {
    start: SearchAskStartV2, sources: SearchAskSourcesV2, delta: SearchAskDeltaV2,
    done: SearchAskDoneV2, error: SearchAskErrorV2,
}
model SearchFailureV2 {
    @statusCode statusCode: 400 | 401 | 404 | 409 | 410 | 413 | 429 | 503 | 504;
    @body body: SearchErrorV2;
}
@route("/search/v2")
@tag("SearchV2")
@useAuth(BearerAuth)
interface SearchV2 {
    @get @route("/capabilities") capabilities(): SearchCapabilitiesV2 | SearchFailureV2;
    @post @route("/query") query(@body request: SearchQueryRequestV2): SearchPageV2 | SearchFailureV2;
    @get @route("/facets") facets(@query kind: "collections" | "tags", @query limit?: int32, @query cursor?: string): SearchFacetPageV2 | SearchFailureV2;
    @post @route("/evidence") evidence(@body request: { evidenceToken: string; }): SearchEvidenceResponseV2 | SearchFailureV2;
    @post @route("/ask") askV2(@body request: SearchAskRequestV2): {
        @statusCode statusCode: 200;
        @header contentType: "text/event-stream";
        @body body: SearchAskEventV2;
    } | SearchFailureV2;
}

model SearchError {
    error: string;
}

@route("/search")
@tag("Search")
interface Search {
    @doc("Hybrid search combining full-text and vector similarity")
    @useAuth(BearerAuth)
    @get
    hybridSearch(
        @doc("Search query string")
        @query
        q: string,

        @doc("Maximum number of results to return")
        @query
        limit?: int32 = 20,

        @doc("Only saves filed directly in this collection.")
        @query
        collectionId?: string,

        @doc("Only saves carrying this tag, matched case-insensitively.")
        @query
        tag?: string,

        @doc("Read-state filter. Defaults to `all`.")
        @query
        readStatus?: SearchReadStatus = SearchReadStatus.all,

        @doc("How far back to look, by save date. Defaults to `any`.")
        @query
        dateRange?: SearchDateRange = SearchDateRange.any,
    ): HybridSearchResponse | {
        @statusCode statusCode: 400;
        @body body: SearchError;
    } | {
        @statusCode statusCode: 500;
        @body body: SearchError;
    };

    @doc("""
        Search with an AI-generated RAG answer, streamed as SSE.

        The `sources` event is always emitted first. When it is empty the run
        stops there: an answer that cites nothing is not an answer, and the
        server refuses to produce one rather than leaving the client to decide
        whether to show it.
        """)
    @useAuth(BearerAuth)
    @post
    @route("/ask")
    ask(@body request: SearchAskRequest): {
        @statusCode statusCode: 200;
        @header contentType: "text/event-stream";
        @body body: SearchAskEvent;
    } | {
        @statusCode statusCode: 400;
        @body body: SearchError;
    } | {
        @statusCode statusCode: 500;
        @body body: SearchError;
    };
}
