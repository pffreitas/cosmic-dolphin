# Headline and brief Home bookmarks

> Context: **reference** — Dated requirements or evidence from current main; inspect its named source revision and later amendments before acting.

| | |
|---|---|
| Status | Approved, revision 4 |
| Date / owner | 2026-11-28 / Paulo Freitas |
| Council | Approved by Paulo; Impeccable verification complete; unchanged reviews retained |
| Size | Standard, at most 3,500 words |
| Generated with | `/Users/paulo.freitas/.agents/skills/spec`, sha256 `4b7583f6a81b9aef4c6e3fbc2dd1eca7411ada5545d48f0ef1fb90689868bbd1`; cosmic-mode Spec playbook |
| Source | `pffreitas/cosmic-dolphin` at main snapshot `6ec291b6d9f2651d04f1a0b0ee5bf8a7dd6fb785`; checkout `feat/landing-page` at `775674e` retained |
| Prototype | [Standalone prototype](./2026-11-27-headline-brief-home/prototype.html), hash `dafe173b8a309f84d461e76d12a5b10a4fd07afa6661682520d155d3e4cad768` |

Code references use the main SHA above, read with `git show`.

[Human approval page](./2026-11-27-headline-brief-home/approval.html).

## 1. Summary

Redesign authenticated web and mobile Home so complete headlines and Cosmic Briefs drive the decision to open a bookmark. For you, Following and Unread share one row hierarchy. Preview the first sentence; Expand reveals the rest inline. Single sentences appear whole without Expand. A quiet source link and save age sit above the headline; followed-user attribution and kept actions follow the brief. Bookmark rows contain no thumbnails. Image-bookmark cards will be designed separately.

Also repair public bookmark destinations, Share eligibility and persisted viewer-heart state. Preserve ranking, capture, reading and surrounding page composition. Success requires real-component and transport proofs of FR-1 through FR-12. This spec grants no implementation or release authority.

Decisions to review are D-9 first-sentence trade-off, D-18 text-only rows and source/age placement, D-11 exact removals, D-16 digest text/sources/Like-only treatment and D-20 compact row refinement.

## 2. Problem and goals

Current rows put provenance before text, clamp headlines and briefs, and cannot reveal the remaining brief inline. The user's TLDR newsletter screenshots supply the reading direction.

| ID | Outcome | Baseline | Target / proof |
|---|---|---|---|
| G-1 | Decide what to open from headline and brief | Clipped rows without Expand | All specified real-component cases satisfy FR-1 through FR-4 |
| G-2 | One presentation across scopes/platforms | Image-led first entry differs from rows | Zero anatomy mismatches in matched fixtures |
| G-4 | Preserve working flows and privacy | Existing contracts/tests | Navigation, action, reading and owner-transition checks pass |

Primary outcome test covers scanning own, followed and reshared entries in each scope on desktop and phone, expanding a multi-sentence brief, opening own/public bookmarks and returning under FR-10. Include a full 300-character title, long first sentence, single sentence, legacy brief, failed/private saves and missing text. Real components and transport-boundary evidence must support the result. A polished mock with hidden text, false AI authorship or an owner-only public destination fails.

Exclude landing/other lists, new summary generation, ranking changes, new digest pages, image-bookmark card design, analytics installation and general scroll-position restoration. No conversion claim is required. Existing `feed_impressions.opened_at` records mark-read, not headline clicks; synthetic data supplies no adoption baseline.

## 3. Current state and constraints

| Current behavior | Evidence at main |
|---|---|
| Mobile Home uses `NativeFeedItem` and web edition composition, not legacy `FeedCard` or old Today's 5/topic chips | `apps/mobile/app/(tabs)/index.tsx:91` |
| Web rows clamp text and reserve thumbnail space; marketing shares lead/row variants | `apps/web/components/feed/feed-item.tsx:588,638`; `apps/web/components/marketing/landing-visuals.tsx:106` |
| Payloads already contain briefs and optional viewer-liked fields, but bookmark feed state is not populated | `packages/apispec/bookmarks.tsp:124,134`; `packages/shared/src/services/feed-ranking.service.ts:1764` |
| Web bookmark entries always use owner detail URLs | `apps/web/components/feed/feed-data.ts:191` |
| Root Redux survives web navigation; native Home survives detail pushes, but focus refresh drops appended pages | `apps/web/app/layout.tsx:127`; `apps/mobile/hooks/useHomeFeed.ts:94` |

Use semantic tokens, serif title roles, body text and platform controls. Mobile Home retains scoped web ink tokens; other native palettes remain unchanged. Amend Home design guidance and matched fixtures together. Scope shared rendering changes to Home; preserve generated themes/client files and unrelated work.

## 4. Users and scenarios

Authenticated owners scan their library and public saves from followed people. No new roles, permissions or markets. Scenarios cover scan/expand/open/return (FR-1–4/10), public actions (FR-6/11), paging/refresh (FR-9), and active actions during account transitions (NFR-3). Failure behavior lives in §8.6.

## 5. Functional requirements

All requirements are Must.

| ID | The system shall... |
|---|---|
| FR-1 | Render every Home bookmark as quiet source link/age, full headline, brief, followed/reshared attribution, then secondary actions. |
| FR-2 | Show complete untruncated headlines and open through existing owner or public-slug contracts. |
| FR-3 | Preview the selected field's first sentence; Expand/Collapse reveal/hide its remaining text inline. |
| FR-4 | Distinguish Cosmic Brief, labelled Page description, failure, private and absent-text states. |
| FR-5 | Place the source link and save age above the headline. Keep followed/reshared attribution below the brief; source links open the original sourceUrl without marking the bookmark read. |
| FR-6 | Retain quiet heart, comments, eligible Share, active Save on others and overflow. Remove “you saved this”, “Why this appeared”, topic tags, own disabled saved icon/“In your library” and reading time. |
| FR-7 | Render no content thumbnails or image previews in Home bookmark rows. Defer the specific image-bookmark card design. |
| FR-8 | Remove Home's large lead and “More for you” split, preserving displayed order and digest placement. |
| FR-9 | Preserve shells, Pick up, capture, ranking, pagination, comments, feedback, swipe, Undo and list states. |
| FR-10 | Retain expansion through scrolling, paging, refresh and open-return; clear on scope/account change or relaunch. |
| FR-11 | Initialize hearts from viewer truth, persist taps, reconcile replies and roll back failures. |
| FR-12 | Preserve digest content/provenance and persisted Like; omit unavailable Comment, Save and Share. |

Acceptance criteria:

- FR-1/8 preserve first-bookmark promotion. Server order digest D, bookmark B, bookmark C still displays B, D, C; all bookmarks use the same hierarchy.
- FR-2 keeps every long-title word readable; public opens never consult owner-private endpoints/caches.
- FR-3 shows a single sentence whole without Expand. Expansion neither navigates nor reveals `cosmicSummary`/key points; publisher text stays labelled. §8.4 defines uncertain boundaries.
- FR-4/5/6 apply FR-6 removals to visible and accessible content. Followed attribution and active Save remain. Failed/private behavior follows §8.6.
- FR-5/7 place one source link and age before the headline in each scope/platform, with no duplicated source/date below. Even payloads containing image metadata render no content image or placeholder. Source opening is distinct from headline/bookmark opening.
- FR-9 retains ordinary reading-write offline rollback and owner-bound Undo across navigation; remaining-minutes/progress in Continue/Pick up stays.
- FR-10 survives row virtualization, appended/refreshed data and open-return. Scope/account clearing occurs before paint.
- FR-11 starts acknowledged liked bookmarks selected and satisfies §8.6 pending/acknowledgment/failure behavior.
- FR-12 retains complete sources and optional key-point terms under §8.4; no control reports success from a local-only toggle or changes source visibility.

Compact rows use the existing space scale: 12px top padding, 4px bottom padding and 4px between the headline, brief, optional attribution and footer. Source and headline form a tight group. Keep source/age vertically aligned in an auto-growing metadata band, with 24px label line height (32px at large text); long domains wrap while age stays together. Source hit targets extend upward into existing row whitespace, leaving the visible source-to-headline gap compact without overlapping adjacent rows or controls. The first web row reuses list top padding; mobile has no extra list inset. Place Expand first in the same wrapping footer as Like, Comment, eligible Save/Share and trailing overflow; there is no separate Expand row. Controls retain 32px desktop/44px touch targets. Wrap the footer at narrow widths or large text, keeping visual and focus order; never shrink or clip controls. Typography, full text, action eligibility and expansion behavior stay as specified.

## 6. Non-functional requirements

| ID | Target | Verification |
|---|---|---|
| NFR-1 | Zero expansion API calls or disk writes | Transport/storage spies |
| NFR-2 | ≤1 added social-truth query/page over ≤50 total returned bookmark/digest subjects; zero without subjects | Repository/API query proof |
| NFR-3 | Zero cross-owner displays/writes or applied stale owner/scope completions | Held A→B and A→B→A integration proofs |
| NFR-4 | 100% matching shared sentence/source-placement cases; zero Home-preview content-image requests/rendering and hydration errors | Cases, hydrated web and native runtime proof |
| NFR-5 | Text contrast ≥4.5:1; controls ≥3:1; targets ≥32px desktop/44px touch; complete text reachable at 200% | Token, keyboard and native layout/accessibility checks |

## 7. UX design

S-1 is web Home `/my/dashboard`, including narrow web. S-2 is native Home, including large text. Both retain three scopes, header/navigation, Pick up and the web rail. Source and age form a quiet top line above the headline. Followed-user attribution remains below the brief. Expand remains separate from headline opening, retains focus and exposes expanded state to assistive technology.

| State | S-1 / S-2 behavior |
|---|---|
| Default/success | Uniform rows; successful actions reconcile in place |
| Loading/processing | Matching text-row skeletons and existing Saving now/capture status |
| Empty | Existing scope-specific empty/capture entry |
| Error/partial | Available rows and current Retry/action-error feedback |
| Offline | Loaded content, existing notice/action availability and rollback |
| Failed/private | §8.6 truthful state; usable headline |
| Changing owner | Old account UI disappears synchronously |
| Permission revoked | Existing public-unavailable page; no private fallback |

Required copy is “Expand”, “Collapse”, “Page description”, accessible “Expand brief” and “Expand page description”. The linked prototype is one standalone HTML made with cosmic-design from current source/tokens/assets. Its evidence limits are in §11.

## 8. Technical solution

### 8.1–8.3 Approach and modules

Reuse feed payloads, local adapters and one bounded viewer-like lookup (D-12).

| Module | Change |
|---|---|
| Web feed-data / native web-home data | Pure source, preview and original/public/owner target adaptation |
| HomeView / HomeEdition | Uniform ordered composition; controlled per-ID view/action state |
| Root web Redux / native owner-keyed Home | Memory-only expansion with owner/scope fences |
| Home-only FeedItem / NativeFeedItem | Full text, new hierarchy/skeletons; direct native text primitives; remove Home image paths and placeholders, with no hidden balancing replicas |
| FeedRepository / FeedRankingService | Typed social-truth batch after final page slice; clone outgoing nested objects, never mutate cached sessions |
| Existing client wrappers/action controls | Captured-owner credentials, one controlled optimistic update, server reconciliation |
| Home design contract/fixtures | Matched platform cases; unchanged presentation for other consumers |

Retain splitting/first-bookmark promotion for FR-8; delete the distinct lead rendering branch only.

Web expansion stores owner, scope and IDs in root Redux. Observe account transitions even away from Home; purge transitions and reject owner/scope mismatches in selectors. Hydrate collapsed without SSR store mutation, then restore browser memory after mount. Native stores the collection above virtualized rows in owner-keyed Home. No new provider, persistence or general scroll restoration.

### 8.4 Contracts and data

| Boundary | Existing fields / target | Rule |
|---|---|---|
| Bookmark | `id,userId,sourceUrl:string`; `title,cosmicBriefSummary?:string` | Ownership, full title/brief and original source link |
| Bookmark | `processingStatus?`, `processingFailureCode?`, `isPrivateLink?`, Open Graph description | Source precedence; image metadata remains unused by Home rows |
| Bookmark | `isPublic?:boolean`, `shareSlug?:string` | Public destination and eligible Share |
| Bookmark | `likeCount,commentCount?:int32`, `isLikedByCurrentUser?:boolean` | New feeds set viewer true/false; absence means unknown |
| Like responses | `likeCount:int32`, `isLikedByCurrentUser:boolean` | Existing bookmark/digest PUT/DELETE replies reconcile exactly |
| FeedItem | type, actor, rankingReason | Scope identity unchanged; reason remains server-side without Home display |
| Web FeedBookmarkEntry | `sourceUrl: string` forwarded from Bookmark; existing formatted `savedAt` | Carry the original URL across the adapter/render boundary without reconstructing it from domain. Native rows already receive Bookmark.sourceUrl |
| Public detail | Web `/s/{encodedSlug}`; native public-slug `bookmarkRoute` | Own saves retain owner routes; others have no private fallback |
| Digest | Existing summary/keyPoints/complete sources/liked fields | No new route/API; plain web heading, existing native reading destination, Like only |

`FeedRepository.findPageLikeState(viewerId: string, subjects: {type: "bookmark" | "digest", id: string}[])` executes one SQL query with bookmark/digest `UNION ALL` branches for the final page's ≤50 total typed subjects. Return subject type/ID, live object `likeCount` and viewer-scoped membership `isLikedByCurrentUser`. Replace only those two fields on cloned outgoing nested objects. Preserve cached sessions, ranking, order, signals and content. A subject deleted before lookup is omitted from the outgoing page, preserving surviving order and cursor semantics; never fabricate membership/counts for a missing row. Prove warm public-bookmark/digest caches, acknowledged Like, then refresh/new client retain current membership/counts.

Digest sources wrap in complete server order, including six sources. Links expose source titles and owner routes; optional key-point terms remain. No inert “+n more”, new fetch or source-publication action.

For processing use capture status; for failed use recovery; for private use an honest note. Otherwise select nonblank Cosmic Brief, then labelled nonblank Page description, then headline/source/date. Expand reveals only the selected plain-text field, never markdown overview/key points.

Trim outer whitespace only. Find the first consecutive terminal run of `. ! ? 。 ！ ？`, including following closing quotes/brackets. ASCII-ending runs qualify before whitespace/end; CJK terminals qualify without whitespace. Keep the terminator. Expand exists only if non-whitespace remains; otherwise show the whole field. No boundary means whole/no Expand.

A period boundary is uncertain when its last token is a dotted-letter abbreviation, 1–4 Unicode letters with uppercase initial, or the entire first segment is one 1–4-letter token. Show the whole field/no Expand in those cases. Lowercase short words in multiword sentences are not ambiguous. Preserve interior text without ellipsis, cap or clamp. Shared cases cover decimals, domains, URLs, punctuation clusters, quotations, CJK and abbreviations. Installed Hermes lacks `Intl.Segmenter`; both clients use this pure rule (D-15).

Home bookmark rows do not render or preload Open Graph images, `cosmicImages` or other content thumbnails. Retire only Home image-selection/placeholder logic; other consumers and API fields remain unchanged. A distinct image-bookmark card is outside this package.

The source line uses the existing `sourceUrl` safe external-link adapter and `createdAt` age formatting. Keep it above the headline, with a separate original-source target; headline routing retains the owner/public-slug contract. Original-source opening records no bookmark read action.

### 8.5 Key flow

Reuse transports. Expansion records no reading action; no new queue or persistence flow.

### 8.6 Errors and edge cases

| Condition | Behavior |
|---|---|
| Failed/private | Truthful recovery/lock note; no publisher fallback/image or claim that hidden notes are displayed |
| Public slug missing/revoked | Unavailable target/public page; no owner endpoint/cache fallback |
| Nonpublic own bookmark | Share unavailable; Home never publishes |
| Viewer-liked absent during rollout/revert | Disabled unknown heart, accessible “Likes unavailable”; later response supplies truth |
| Viewer query fails | Feed error/Retry; never invent false membership |
| Like pending during refresh/remount | One write/ID; Home owns optimism; older reads cannot overwrite pending/newer writes |
| Like acknowledgment/failure | Reconcile returned truth or restore confirmed truth/count with current error feedback; no offline queue |
| Account/scope change during action | Synchronously clear visible state; fence credentials by captured owner and UI completions by active owner/scope generation or operation identity, including A→B→A. Owner equality alone is insufficient |

### 8.7–8.8 Privacy and measurement

Retain owner-bound private fields, public serializers and publication controls. Never send bookmark text/URLs in new diagnostics. Reuse feed error logs/metrics.

### 8.9 Delivery and rollback

Deliver one complete feature PR from a fresh branch off current remote main to `main`; recommend squash after exact-head checks. Current policy permits merge/squash/rebase with no protection/rulesets/required reviews; reread at delivery. Spec approval grants no implementation, push, merge, deployment or TestFlight authority.

PR checks run web accessibility/lint/tests/tokens and mobile lint/types/Jest. Web typecheck/build run post-merge in deployment, so both are required locally before merge. Before push, prove fresh contract inputs, web/mobile lint/types/full suites and tokens. Backend changes also require [release-runbook](../runbooks/backend-and-testflight-release.md) serial disposable-DB tests, fresh shared/client/API/worker builds and actual Linux API/worker image/startup proofs. Preserve shared Docker resources.

An authorized merge triggers independent backend/web production workflows and mobile internal builds. Optional-liked compatibility permits either deployment order; no migration/flag. Roll back through reviewed revert/redeploy; installed mobile clients require a new binary. TestFlight separately requires authorization, production build, submission, Apple processing and intended-group assignment. A green internal scheduling job is insufficient.

### 8.10 Proof strategy

| Level | Proves |
|---|---|
| Shared cases | Sentence, source placement and no-content-image boundaries |
| Real web/native components | Full titles, Expand, every scope/state and kept actions; matched fixtures in both modes and large text |
| Navigation/transport | Public-only opens, owner-fenced actions and expansion on return |
| Repository/API | Viewer-like page hydration, cache rereads and account separation |

Label mock, simulator, physical/session and signing evidence separately; none substitutes for another.

## 9. Risks

| Risk | Mitigation / owner |
|---|---|
| Long first sentences increase row height | Accepted trade-off; no hidden text / PM |
| Segmentation yields useless fragments | D-15 whole-text fallback and shared cases / Architect |
| Shared rendering redesigns marketing | Home opt-in and unchanged-consumer regression / Designer |
| Stale viewer/account state misleads or leaks | Page truth lookup and held boundary proofs / Architect |
| HTML prototype implies native/API proof | Explicit §11 evidence limits / Lead |

## 10. Decisions

| ID | Choice and basis |
|---|---|
| D-1 | User chose TLDR reading rhythm within Cosmic Dolphin's design system, without adopting TLDR branding. |
| D-2 | User chose both platforms/all three scopes, superseding proposed mobile scope-tab removal. |
| D-3 | User requested a spec endpoint only; release authorization remains separate. |
| D-6 | Lead targets current main, avoiding unrelated landing-page checkout work. |
| D-7 | Authenticated Home scope excludes landing; shared renderers require opt-in. |
| D-9 | User chose first sentence/Expand over a 120-character cap; long first sentences remain whole, expansion lifetime is memory-only. |
| D-10 | Superseded by D-18: the earlier stable one-in-three thumbnail choice is retired for these Home rows. |
| D-11 | User chose exact Home removals in FR-6; ranking fields and useful secondary actions remain. |
| D-12 | Locked scope includes bounded public-open/Share/heart correctness; existing fields avoid a new summary pipeline/client package or digest page. |
| D-13 | User authorized Sol/Codex for remaining reviews after Claude quota failure; vendor diversity is lost. |
| D-14 | Lead applies the same preview rule to labelled publisher fallback; never claim it is Cosmic or reveal long overview. |
| D-15 | Lead chose conservative uncertainty fallback over dictionary/dependency-based segmentation; avoids “Dr.”-only previews but shows some real short/abbreviation-ending sentences whole. |
| D-16 | User chose digest text/keypoints/complete sources/persisted Like; omit unavailable Comment/Save/Share and retain native reading target. |
| D-17 | Lead preserves displayed sequence/first-bookmark promotion when deleting lead styling; direct native text avoids hidden balancing; D-18 removes Home image machinery. |
| D-18 | User removed bookmark thumbnails, deferred image-bookmark cards, and moved source link/age above the headline. This supersedes D-10 and the earlier source-below-headline placement. |
| D-19 | User requested spacing fixes. Overflow grouping and target corrections remain; its larger spacing values are superseded by D-20. |
| D-20 | User requested Impeccable to make rows more compact. Use 12px top/4px bottom padding, tight text groups and one wrapping footer with Expand first; preserve readable type, complete text and full targets. |

All user scope decisions are settled. This spec supersedes older mobile tab-removal/lead-first/reason/provenance/tag/time display rules for Home only. Preserve those files and unrelated uncommitted work; document precedence in the new Home contract.

## 11. Readiness and assumptions

Paulo approved revision 4 and its prototype on 2026-11-28, design only. Accepted source SHA256 `30194439435e16ce216e4f64c30086eb60c57fc4c97b02b1435b22cfe633887e`; accepted prototype SHA256 `d0209bdda855bc1006d7ee2dac014e9466c1d67fb66255a6f43635643ea973a8`. Approval-status edits preserve the accepted design. Independent Impeccable layout and mechanical assessments identify the separate Expand band and excess padding as the density defect. Compact-row verification passed across scopes, themes, text sizes and narrow widths, including aligned wrapped sources, complete text, retained targets and footer wrapping. Earlier council/simplification, target corrections and unchanged contract, privacy, expansion, action and delivery reviews remain valid. There is no open implementation decision; image-bookmark card design remains deferred.

Prototype records are schema-grounded synthetic data with mocked transitions. Revision 1 full-suite/parser-layout and digest checks passed with zero page errors or outbound requests. Revision 2 changed-state checks passed across scopes, layouts, themes and text sizes, including source-versus-headline opening, touch targets and account clearing. Revision 3 passed matched-scope checks and 252 layout/target cases. Revision 4 passed 143 matched-scope checks and 540 compact-layout cases with zero page errors/outbound requests. The detector’s four unchanged warnings concern the synthetic browser frame, not bookmark rows. These prove HTML design only, not live APIs, native rendering, signing or spoken accessibility. Account-epoch mock acknowledgements do not prove real per-scope completion fencing. Assume neither production-data completeness nor a numeric adoption target.

The later implementer checks operational proof availability before each corresponding gate. If device/session/build capability is unavailable, record the specific gap without claiming proof or passing the gate. No prior task's beta waiver applies. Release authorization remains with Paulo.

## 12. Glossary

Cosmic Brief is `cosmicBriefSummary`, distinct from the long markdown overview. Page description is visibly labelled publisher text. Home row means this text-only authenticated bookmark presentation, with source/age above the headline. Expansion retention retains view state when an entry is present again; it does not restore pagination or scroll position.
