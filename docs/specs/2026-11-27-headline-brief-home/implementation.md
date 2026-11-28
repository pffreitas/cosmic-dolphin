# Headline and brief Home — implementation record

| | |
|---|---|
| Current outcome | In progress: baseline and contracts recorded; implementation not yet verified |
| Next gate | Test-first backend like-state lookup, then web and native rows |
| Owner / blocker | Cosmic Mode Feature implementation owner (single owner, no fan-out) / none |
| Branch | `headline-brief-home` in an isolated T3 worktree |
| Base | `origin/main` `738681fde4e81154d0508f794629b50e2234b024` (worktree reset from inherited `775674e` landing snapshot; no landing work carried) |
| Head | see `git log` at handback |
| Plan | [Approved spec, revision 4](../2026-11-27-headline-brief-home.md); [prototype](./prototype.html); [approval page](./approval.html). Copied byte-identical from the parent workspace (spec `73882d05…`, prototype `dafe173b…`, approval `264aa1b0…`). |

## Throughput checkpoint

1. **Blocking first steps.** Reset the worktree onto current `origin/main`, install with `bun install --frozen-lockfile`, record baseline web/mobile/API suites, confirm every field and endpoint the spec names exists (`Bookmark.isLikedByCurrentUser`, `likeCount`, `isPublic`, `shareSlug`, `sourceUrl`; `Digest.isLikedByCurrentUser`, `likeCount`, `sources[].title`; bookmark and digest like PUT/DELETE `LikeResponse`). No TypeSpec change is needed, so the generated client is untouched.
2. **Independent workstreams.** Three layers: backend page like-state (shared repository + ranking service), web Home (adapter, Redux view state, Home-only row, transport), native Home (adapter, owner-keyed state, Home-only row). The sentence rule and matched cases are shared by both clients through a docs fixture.
3. **Shared mutable state.** The ranking session cache is shared across requests; the lookup only clones outgoing objects and never writes back. Web root Redux is the only cross-navigation client state; expansion and like records are keyed by owner epoch so two accounts never share a key. Native state lives inside the owner-keyed `HomeEdition`, so an account change remounts it.
4. **Smallest safe decomposition.** One owner. The web adapter, Redux slice, row component and fixtures are coupled through one entry shape, and the native side mirrors the same contract; splitting them would serialize on the shared shape and the shared case fixture. Fan-out is not authorized for this task.

## Data shapes chosen before code

- Backend: `PageLikeSubject = { type: "bookmark" | "digest"; id }` and `PageLikeState = subject + { likeCount; isLikedByCurrentUser }`. `FeedRepository.findPageLikeState(viewerId, subjects)` runs one `UNION ALL` query after the final page slice. `pageFrom` clones outgoing items with the two fields replaced and omits subjects the lookup did not return.
- Clients: `BriefPreview = { full; first; more }` from one pure rule (`segmentBrief`), byte-identical in both apps and checked against `docs/design-system/home-rows/cases.json`.
- Clients: row text is a discriminated union (`cosmic | publisher | processing | failed | private | none`); hearts are `{ known: false } | { known: true; liked; count }`; like records are `{ ownerEpoch, pending?: { opId; liked; base }, confirmed?: { liked; count; seq } }`.

## Coverage

Filled as each unit lands. Every row points at a real test or commit.

## Evidence and deviations

- Baseline runs and their results are recorded below as they happen.
