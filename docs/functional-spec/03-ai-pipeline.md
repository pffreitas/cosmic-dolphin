# 03 · AI pipeline

> Context: **reference** — Original revamp behavior requirements; new/exists labels are historical baseline, not implementation inventory.

> Baseline labels (`new`, `exists`, “today”) refer to the original revamp, not this checkout.
> Check contracts/migrations/source before implementing; see [scope and amendments](../README.md).

What happens between a URL being saved and a bookmark being useful. Runs in `apps/worker` off pgmq;
all model calls live in `packages/shared/src/ai`.

## Phases

The durable timeline (`bookmark_processing_runs` / `bookmark_processing_events`) **exists**, with
per-phase token and cost accounting. This revamp fixes the phase vocabulary so the UI can label it,
and adds the filing phase.

| # | Phase | Status | Produces | User-facing label |
| --- | --- | --- | --- | --- |
| 1 | `fetch` | exists | Raw HTML in `scraped_url_contents`, Open Graph into `metadata` | Fetched page |
| 2 | `extract` | exists | Readable content, `wordCount`, `readingTime`, `cosmic_images`, `cosmic_links` | Extracted content |
| 3 | `summarise` | exists | `cosmic_brief_summary` (1–2 sentences), `cosmic_summary` (full brief), key points (new), `home_headline` and `home_opener` | Summarising… |
| 4 | `tag` | exists | `cosmic_tags` | Tagging |
| 5 | `file` | **new** | `collection_id`, or a new-collection proposal | Filing into a collection |
| 6 | `embed` | exists | `content_chunks` with pgvector embeddings, `search_document` | *(not surfaced)* |

Phases 1–5 are surfaced in the UI. `embed` runs silently — it has no user-legible output and showing
it would pad the progress list with noise.

Search never buys vectors by itself. When an approved one-time backfill is needed, queue one
`search_embed_missing` message per save (`{ bookmarkId, userId }`) on `bookmarks`. The worker embeds the
stored text only, skips saves that already have current vectors, and changes neither the save's status
nor its feed dates. Migrations run before the new worker is deployed, so hide messages of a type the live
worker does not know until after the deploy; `20261220000000_search_embedding_backfill.sql` is the example.
The job refreshes the readable text before embedding it, and embeds each stored text, because nothing in
the schema limits a save to one. Search counts a save
as missing vectors only when it has readable text and none of its stored texts has current vectors.

Phases are sequential and each is independently retryable. A failure in `summarise` does not prevent
`tag`, `file`, or `embed` from running on the extracted content.

## Outputs

**Brief summary** (`cosmic_brief_summary`, exists) — 1–2 sentences that lead with the takeaway and
its specific names or numbers. The model aims under 220 characters; 240 is the hard cap. Declarative,
no hedging, no "This article discusses". Used in feed items and library rows.

**Full brief** (`cosmic_summary`, exists) — a paragraph plus **key points**. Each field has its own
job: key points add distinct supporting facts, the overview explains the argument, sections follow
the source's own structure. Key points are *findings, not a sequence* — the UI renders them with a
dot marker, never numbered — aimed under 110 characters with a 140 hard cap. Articles, videos and
readable link-posts get 2–5; plain posts get 0–5, and a one- or two-sentence post gets at most two
and no overview or sections. One structured summarisation turn returns the title, brief, key points,
overview, any content-specific sections, and Home's headline and opener. Store the key points as a JSON array
(`cosmic_key_points`) from that turn rather than parsing markdown; render `cosmic_summary` from the
structured result. For an unusable source (paywall, consent page or error), leave the full brief
empty rather than inventing content. A failed full structured response retries once with just the
title, brief, key points, headline and opener; that turn applies the same source rules.

**Headline and opener** (`home_headline`, `home_opener`) — the copy that leads a save on Home. The
headline states the source's main point in up to 80 characters, aiming for 60. The opener is one
sentence that adds a detail, up to 160 characters, aiming for 110. Both keep the source's
qualifications, and name who holds an opinion or a disputed claim. The two are stored together or not
at all: when either is blank or too long, both columns are NULL, and nothing is cut to fit. An
unusable source clears them. A failed model call leaves the stored pair alone. They are never part of
a `Bookmark`, search text or logs, and saves made before this feature are not backfilled.

**Source kinds** — the prompt treats the source as untrusted data and names its kind: `article`,
`youtube`, `tweet` or `link_post`. An X post whose one eligible link was read is a `link_post`: the
summary covers the article, uses English regardless of source language, and attributes the poster's framing or
dissent to the poster; a rebuttal's stance is in the brief or the first key point. When the linked
read failed, or the `link_post` turn finds a paywall, consent or error page, the post is summarised
as a `tweet` and the brief names the unread host. In the second case the row first keeps only the
post (see [content extraction](../content-extraction.md#x-posts)), so tags, search and embeddings use
the post too. Only an unusable post-only turn fails the save as an unusable source.

**Title** — a standalone article keeps the page's own title, even a generic one. An X post's title
waits for the summary: the readable linked article's title, else the model's title, else the post's
source title. A title typed with a save or set by the owner, even to the same value, is the
owner's, and no fetch, Retry or Regenerate replaces it. The bookmark records this internally as
`metadata.titleOrigin` (never returned by the API); rows saved before it existed keep their title.

**Tags** (`cosmic_tags`, exists) — 2–5 lowercase topical tags. Reuse the user's existing tag
vocabulary before inventing new ones: pass the user's top 50 tags as candidates so the library
converges instead of fragmenting.

**Filing** (new) — see below.

**Provenance** — every output records the phase, model id, and source content it derived from. This
already flows into `bookmark_processing_events`; the UI reads it for "summarised from the full
article" and the digest's "Built from" line. Each summarise turn records `metadata.kind`, its outcome
and, for X link-posts, `linkedUrl` and `linkedStatus` (`used`, `failed` or `unreadable`).

## Filing

The new `file` phase places the bookmark in the user's collection tree.

Given the user's existing tree, the bookmark's tags, and its brief summary, the model returns one of:

1. **An existing collection id** — the common case. Prefer an existing collection over creating one.
2. **A new collection proposal** — `{ name, parentId }`. Not created automatically. It lands in
   `collection_suggestions` (new) and surfaces in the Library rail as an AI callout with
   **Create** / **Not now**. A proposal needs at least 5 supporting bookmarks before it is offered.
3. **`null`** — leave in Inbox. The correct answer when the tree has no good home and there is not
   yet enough evidence for a new one. Inbox is a valid resting place, not a failure.

**The override rule.** When a user manually files a bookmark, set `filing_source = 'user'` (new).
The pipeline never moves a bookmark whose `filing_source` is `'user'`, on any subsequent run. This
is the difference between a system that helps and one the user has to fight.

## States

`bookmarks.processing_status` **exists**: `idle | processing | completed | failed`.

| State | Meaning | UI |
| --- | --- | --- |
| `processing` | A run is in flight | Staged progress inside a real row |
| `completed` | All surfaced phases succeeded | Normal item |
| `failed` | A surfaced phase exhausted its retries | Failed phase with **Retry**; the row stays usable |
| `idle` | No run has started, or a private link | Row with user-supplied content only |

**Partial success is normal and must be represented.** A bookmark whose `summarise` failed but whose
`extract` succeeded is `failed` overall, yet still shows its content, tags, and filing. The UI shows
the failed phase in place of the brief, not in place of the page.

## Retries

Transient failures (timeout, 5xx, rate limit) retry with exponential backoff up to 3 attempts inside
the worker. Permanent failures (404, 403, robots exclusion, unparseable content) fail immediately —
retrying them wastes tokens and delays the queue.

A manual **Retry** from the UI (`POST /bookmarks/{id}/reprocess`, new) starts a fresh run, optionally
scoped to one phase, and appends to the existing timeline rather than replacing it.

Concurrency against model providers is already bounded with `p-limit`; keep new phases inside the
same limiter.

## Progress delivery

The client learns about phase changes through the existing Supabase realtime subscription on the
bookmark row, plus `GET /bookmarks/{id}/processing-timeline` (exists) on mount and on reconnect.

Emit **one event per phase transition** — not per token. The UI is a four-line checklist; streaming
tokens into it produces flicker and burns realtime quota for no user benefit.

## Cost

`bookmark_processing_runs` already records input, output, reasoning, and cached tokens plus
`cost_usd` per run and per event. Two things to add:

- A per-user daily processing budget, enforced before enqueue. Over budget, the bookmark saves with
  `processing_status = 'idle'` and a **Summarise now** action on the row.
- Cost per phase surfaced in an internal-only view. Filing and tagging should be cheap models;
  summarising is the only phase that justifies a frontier model.
