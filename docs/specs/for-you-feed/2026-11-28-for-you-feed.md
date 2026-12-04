# For you feed availability

> Context: **reference** — Dated requirements or evidence from current main; inspect its named source revision and later amendments before acting.

| | |
|---|---|
| Status | Approved r1 |
| Approval | Paulo, 2026-11-29 |
| Date | 2026-11-28 |
| Owner | Paulo |
| Council | PM, Architect and Designer final reads passed for r1 |
| Generated with | /home/paulo/.codex/skills/spec/SKILL.md, package sha256 4b7583f6a81b9aef4c6e3fbc2dd1eca7411ada5545d48f0ef1fb90689868bbd1; cosmic-mode Spec playbook |
| Revision | cosmic-dolphin 738681fde4e81154d0508f794629b50e2234b024; for-you-feed-fallback |
| Links | [Product prototype](prototype.html), [Human approval](approval.html), [Current feed spec](../../functional-spec/05-feed.md) |

Code references describe the named checkout. This spec supersedes the For you availability rules in the older feed specification only. Other scope behavior remains unchanged.

## 1. Summary

For you hides unread saves through age, serve-count and candidate limits. Recover that reading before public discovery, keeping Signal Home on web/native. First-save onboarding remains sufficient without eligible supply; no starter corpus. Privacy and explicit exclusions take precedence. Success requires readable content when eligible supply exists; failure/offline never proves exhaustion.

**Decisions to review:** D-1 onboarding exception; D-2 fallback order; D-4 finite reading minimum; D-5 public activation; D-6 relevance ranks rather than excludes.

## 2. Problem and goals

Ranking-induced emptiness hides reading still available in Library. §3 identifies the age, seen-drop, prefilter-cap and cache-pruning paths.

| ID | Outcome | Metric | Baseline | Target | Measured by |
|---|---|---|---|---|---|
| G-1 | Avoid no-content visits caused by ranking | Empty successful first pages with eligible supply | Unmeasured; reproducible in current code | 0 in regression scenarios | Real repository/API and client navigation proof |
| G-2 | Preserve deliberate choices and privacy | Exclusion or ownership violations | No production audit | 0 | Cold/warm and account-switch integration proof |
| G-3 | Reading rather than filler | Existing mark-read action completes after opening recovered content | No usage baseline | Demonstrate the primary outcome before release | Actual own bookmark read_at, not a card-count assertion |

**Primary outcome test.** On each client, a returning account with only 200-day-old or repeatedly served unread saves opens one from Home and marks it read through real transport. Processing rows, digests, CTAs, duplicates or unopenable cards fail this proof.

**Non-goals.** Starter content, Home redesign, new ranking signals, weight tuning, impression instrumentation, read-item resurfacing, Explore ranking, Today's 5, Continue reading redesign, or new infrastructure.

## 3. Current state

At checkout `738681f`, the ranker applies a 90-day activity window, drops items after five unopened serves, and caps candidates before all exclusions (`packages/shared/src/repositories/feed.repository.ts:300`, `packages/shared/src/services/feed-ranking.service.ts:486`, `:1136`). Warm pages prune owner state without refill (`:1777`). Repeated returned rows count as serves, not measured viewport impressions (`:1809`).

Explore supplies public-selection guards but ranks by global engagement (`packages/shared/src/repositories/explore.repository.ts:185`, `packages/shared/src/services/explore.service.ts:17`). Web non-own links currently use owner detail (`apps/web/components/feed/feed-data.ts:191`). Native first-run ignores available feed cards (`apps/mobile/app/(tabs)/index.tsx:65`). Web adapters disguise feed errors as empty success (`apps/web/lib/api/bookmarks.ts:126`, `bookmarks-client.ts:159`).



## 4. Users and scenarios

Returning readers recover overlooked saves (FR-2–4). Personal exhaustion enables discovery (FR-5–7); no supply enables onboarding/caught-up (FR-8–9). Last-card actions recover reading (FR-10); offline readers retain same-account content (FR-12).

## 5. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Every successful For you first page shall contain a readable bookmark when eligible supply exists, after live checks and deduplication | Must |
| FR-2 | Activity age or candidate-cap position shall not make eligible own unread supply appear exhausted | Must |
| FR-3 | Passive unopened serves shall demote own unread saves without permanently removing them | Must |
| FR-4 | The edition shall prioritize current personal picks, then resurfaced own unread, with public discovery activated only when personal readable supply is exhausted | Must |
| FR-5 | Public fallback shall use eligible public saves, suppress viewer-owned URLs in every library state, and deduplicate articles across tiers | Must |
| FR-6 | Every ranked item shall carry a truthful server-authored reason. Public fallback shall not claim a follow relationship or use global popularity to rank | Must |
| FR-7 | Every returned public card shall pass live visibility, archive, feedback and bilateral-block checks, and open through its public slug | Must |
| FR-8 | First-save onboarding shall appear only for accounts with successfully loaded all and archived counts both zero, and a successful first page containing no readable cards or active captures | Must |
| FR-9 | A successfully exhausted returning feed shall show an actionable caught-up state | Must |
| FR-10 | Removing the last visible readable item shall trigger one next-content request before declaring exhaustion, preserving action acknowledgement, rollback and Undo | Must |
| FR-11 | An edition shall be finite, without repeated article identities across pages or cursor loops | Must |
| FR-12 | Failure/offline shall retain loaded same-account cards with recovery, never claim successful exhaustion, and never expose a previous account's state | Must |
| FR-13 | Following and Unread shall retain their membership and order | Must |

**Acceptance criteria.**

- **FR-1:** Pending plus one eligible bookmark still places that bookmark on page one. A pruned warm head refills when safe supply remains.
- **FR-2:** One 200-day-old unread appears. One eligible save behind 600 dismissed rows also appears.
- **FR-3:** A sole unread save remains eligible after 12 serves. Fresh personal picks precede it.
- **FR-4:** With personal supply, no fallback public card is added. Without personal supply, public fallback becomes eligible.
- **FR-5:** A URL already read, archived or postponed by the viewer cannot return as another person's public card. Two public copies produce one card.
- **FR-6:** Changing only global likes cannot change fallback order. A stranger's reason does not assert following.
- **FR-7:** A cached card made private or blocked disappears on the next response. No private-detail endpoint opens it.
- **FR-8:** A zero-library account with public content sees the edition on both clients. With no supply, it sees first-save onboarding.
- **FR-9:** Read/archived-only library plus no public supply shows caught-up with working actions. See §8.6 for failure distinctions.
- **FR-10:** Last-card action requests exactly one fresh first page after acknowledgement, independent of tail cursor. Successful empty never recursively refreshes. Failed writes restore the card, and Undo does not duplicate it.
- **FR-11:** At most each session item appears once through pagination. Exhaustion returns no next cursor.
- **FR-12:** Verify offline/cache and failure cases in §8.6, including account A to B during refill and an active save form.
- **FR-13:** Fixed-clock fixtures retain existing scope output; only shared public links receive the necessary public-slug correction.

## 6. Non-functional requirements

| ID | Category | Target | Verification |
|---|---|---|---|
| NFR-1 | Availability | 0 false-empty successful first pages in the acceptance matrix | SQL/API plus real client transport |
| NFR-2 | Privacy | 0 hard-exclusion, private-field or cross-account leaks | Cold/warm state flips, failed queries, A to B |
| NFR-3 | Compatibility | 0 serialized API field/enum changes | Compiled OpenAPI comparison and old response fixtures |
| NFR-4 | Cost | Each own partition, followed arm and public arm returns at most candidateCap rows; digest/pending limits remain finite | Repository assertions and query plans on duplicate-heavy/over-cap fixtures; SQL scan work is not claimed bounded |
| NFR-5 | UX | 0 runtime errors or page overflow in prototype at 390/1280 CSS pixels; 44px touch targets, 4.5:1 text contrast | Browser checks and current token contrast suite |

No production latency baseline or improvement is claimed. Implementation records cold/warm timings and query plans on identical seeded fixtures before release.

## 7. UX design

**Flow.** Home → first available tier → card → existing actions (§8.5). Preserve shell, lead/rest, Saving now, Continue reading, scopes and capture entry; no discovery lane or extra nudge.

| Screen | Default/success | Loading | Empty | Error/partial | Offline |
|---|---|---|---|---|---|
| S-1 web Home | Current or recovered lead/rows; truthful reason | Current skeleton | First-save or caught-up per §8.6 | Retain cards, retry | Same-account cached cards or connection notice |
| S-2 native Home | Same policy in approved native Home primitives | Current skeleton | Same distinctions; counts cannot hide public lead | Retain cards, retry | Same-account cache only |

Pending-only retains Saving now and processing-specific copy. Public permission failure uses existing unavailable detail. Account change clears local private state immediately. No new permission prompt is introduced.

**Copy.** Header "Picked for your reading". Caught-up "You're caught up for now." and "No more reading picks right now. Save a link to bring something new into your library." with existing URL field and "Save link". Pending-only "Your link is being prepared. Reading picks will appear when available." Reasons are server-authored. Own age fallback can say "Saved earlier and still unread." Repeated-serve fallback can say "From your unread saves. You haven't marked this read." Public recency can say "Recently shared publicly." because its horizon is 30 days. Stronger interest claims require actual signal evidence.

**Prototype.** [Standalone HTML](prototype.html), built from current Home source and embedded generated tokens, Inter/Source Serif fonts and brand assets. Synthetic records and simulated transport are labeled outside the product frame. It covers primary, old/seen own, public, zero-library public, first-save, caught-up, pending-only/mixed, loading, partial/initial error, cached/uncached offline and owner change. Modal reader substitutes for navigation; compact web is not a native binary proof. No extra product styling is approved by those substitutions. Reuse existing native/web primitives and accessibility rules, with announced refill/error status and preserved focus. Following/Unread fixtures demonstrate scope preservation only.

## 8. Technical solution

### 8.1 Options considered

| ID | Option | Consequence | Verdict |
|---|---|---|---|
| O-1 | Raise age/candidate limits | Keeps exclusion/cap starvation and cached-head gaps | Reject |
| O-2 | Extend existing session ranker with disjoint own partitions and on-exhaustion public retrieval | One shared policy and finite edition | Choose |
| O-3 | Client-merged fallback endpoint | Duplicates policy and pagination on two clients | Reject |

### 8.2 Architecture
Existing modules retain responsibility: repository selects safely; ranker scores/orders sessions; page materialization rechecks eligibility; web/native render and recover after actions.

For you only: apply complete applicable hard exclusions before every source-arm limit, plus existing seen eligibility before the followed-arm limit. An excluded prefix must not hide personal supply. Retrieve own primary (existing activity window/serve threshold) and resurfaced (all other eligible own unread) as disjoint partitions, applying partition conditions before each limit. Score separately with existing signals; never combine newest rows under one cap or discard the last eligible own candidate through score/seen/diversity passes.

Order current personal picks, then resurfaced own. Only if these contain zero readable bookmarks, query public fallback. Digests and pending do not prevent fallback. Public uses the Home signals, truthful recency when personal evidence is absent, and no global engagement score. Passive serves can demote public candidates without eliminating safe fallback supply.

Reserve first-page reading whenever supply exists: at most requested limit minus one non-readable entries precede it, including limit one. Keep pending first within that allowance; retain remaining pending entries in the finite session. Rebuild an incompatible no-cursor cached prefix once for its requested limit. Never shift already-issued session positions.

### 8.3 Changes by component

| Component | Change |
|---|---|
| Feed repository | SQL-safe disjoint own partitions, distinct public fallback, live eligibility |
| Feed ranker/session | Tier activation, dedup, bounded scoring, safe first-page refill and terminal For you expiry |
| Shared web feed adapter | Public-slug href for non-own cards; explicit error propagation |
| Web/native Home | Honest states, first-run gate, acknowledged last-action refill and owner fences |
| Feed API log | Aggregate outcome and tier counts |

### 8.4 Contracts and data
Keep `GET /bookmarks/feed`, `FeedItem`, `FeedResponse`, existing item enum and wire cursor shape. No migration. Public fallback uses `followed_save` or `reshare`, actor and `bookmark.shareSlug`; the reason never implies following. `nextCursor` is omitted on wire at termination.

| Repository boundary | Required signature and result |
|---|---|
| Own retrieval | `findOwnForYouCandidates(userId: string, options: { now: Date; windowSince: Date; seenDropAfter: number; limit: number }): Promise<{ primary: BookmarkRow[]; resurfaced: BookmarkRow[] }>` |
| Public retrieval | `findPublicForYouCandidates(userId: string, options: { now: Date; since: Date; limit: number }): Promise<FollowedSaveRow[]>` |
| Page eligibility | `findLiveForYouBookmarks(userId: string, ids: string[], now: Date): Promise<BookmarkRow[]>` with owner-scoped own and currently safe shared rows; rejects on failure |

**Identity.** Use exact persisted `source_url` everywhere, including pre-cap distinct selection, viewer-library suppression and session dedup. Modern storage uses `normalizeUrl`; legacy textual variants remain distinct. Do not mix normalized in-memory equality with raw SQL equality. This does not promise destination-level canonical equivalence.

**Hard eligibility.** Own rows must be unread, unarchived, not future Later or processing, and free of exact-ID dismissal and case-insensitive muted tags. Apply these against the complete feedback relation before limits, not the capped feedback sample. Followed and fallback rows require public/unarchived status, a handle/slug, bilateral block safety, no private-link status, applicable feedback and no matching viewer-library identity in any state. Other owners' read/Later state is not the viewer's state. Public fallback additionally requires completed processing, nonblank title/brief and creation within 30 days. No additional affinity threshold applies. Complete applicable feedback guards also cover pending and digest sources.

Every Not interested record excludes its exact bookmark ID. For you also suppresses other non-own cards with the same persisted URL when the dismissed target was non-own and still exists. It never suppresses a deliberately saved own copy by URL. After target deletion, only ID protection survives. Select one deterministic public representative per identity before limiting. Within each own partition, retrieve creation/id descending, then apply current scoring with deterministic ties. Session dedup preserves the earlier tier. Hard failures never become unfiltered results.

Web non-own opens `/s/{shareSlug}` using the existing public contract `GET /bookmarks/shared/{slug}`. Native retains its existing slug route. Missing slug is ineligible, never an owner-detail fallback. The public detail endpoint remains public; feed block checks occur during selection/materialization and do not claim to make public links inaccessible.

Both web feed adapters reject failures rather than fabricate `FeedResponse`; Home handles feed failure independently of count/rail results.

### 8.5 Key flows
The existing action controller hides optimistically. After acknowledgement, request exactly one fresh same-owner first page. Fence stale responses against newer actions. Failed writes restore the card; Undo preserves owner-bound ordering without duplicates or an offline reading queue.

### 8.6 Error handling and edge cases

| Condition | Required behavior / user result |
|---|---|
| Warm first page pruned or incompatible with requested limit | Scan remaining session slots; rebuild head once if no readable item remains. Return the next eligible item or proven exhaustion |
| Public head while personal eligibility changes | Probe personal supply on no-cursor request; replace head if personal reading is now eligible |
| Continuation pruned | Advance original positions through the session, without re-ranking/refill |
| For you continuation references an expired or missing session | Empty terminal continuation with no next cursor; explicit refresh starts another edition |
| New saves change head | Create a new session; retain issued ordering until expiry |
| Feedback or live eligibility cannot be checked | Fail the request. Retain same-account loaded cards and retry. Never claim exhaustion or bypass guards |
| Last-card write fails / Undo | Restore original visible state through the action controller; preserve toast and write ordering |
| Successful zero supply with no library or captures | First-save onboarding; unknown/failed counts never prove new account |
| Successful zero supply with library | Actionable caught-up state, preserving any sourced digests |
| Pending only | Saving now and processing-specific copy; no caught-up claim |
| Request fails with cards loaded | Keep cards and distinct error/retry notice; known-invalid cards stay removed |
| Offline without cache | Connection/retry state; no exhaustion claim or fabricated recommendations |
| Account A to B during form/action/refill | Synchronously hide A's items, input, sheets and toasts; fence completions/cache by owner; keep already-enqueued writes owner-bound |

Live validation covers state observed by the page query, not mutations after it. A public detail that becomes unavailable opens the existing unavailable state without private fallback.

### 8.7 Security and privacy
Use complete SQL feedback and bilateral block predicates on cold and warm pages. Shared DTOs use `stripPrivateCaptureFields`. Viewer-library and dismissed-URL checks remain internal and never expose another owner's private row. Offline cards are the same-account cached snapshot, not a claim of current public permissions.

### 8.8 Observability and analytics
Extend existing `Feed ranked` log with first-page `readable_count`, `tier_counts` for primary/resurfaced/public, `public_fetched`, `refilled`, and `outcome` of readable/exhausted. These are internal fields, not wire fields. Log no new URLs, titles or item-attribution payloads. Observed exhaustion is not proof that retrieval missed nothing. Existing `read_at` proves the mark-read workflow, not measured attention or completion.

### 8.9 Rollout, migration and rollback
One complete feature PR targets `main`; no migration or new flag. Before delivery, the release owner re-reads live protections, permitted merge methods and required checks. Merge without bypass only under separate authorization; mismatches update this contract first.

Local implementation gates include fresh contract compilation, the runbook's serial disposable-DB backend tests, affected web/native tests, lint/typechecks and actual API/worker Linux image proofs before release. TypeSpec edits require the full generation pipeline. PR accessibility/mobile workflows are separate from main's path-triggered backend/web deploys and native internal-build scheduling. TestFlight requires its release workflow and separate artifact/group proof. There is no assumption that a PR check proves deployment.

The unchanged wire contract permits backend before updated clients. Old native builds retain their old first-run behavior until distributed; backend availability is not native acceptance. Rollback is a reviewed package revert without data rollback. Report backend, web and native states separately because installed native binaries persist. A confirmed privacy/exclusion violation blocks release and requires correction or rollback within release authorization.

### 8.10 Test strategy

| Level | What it proves |
|---|---|
| Disposable Postgres | Pre-cap exclusions, disjoint seen partitions, over-cap dismissed own/followed rows, public distinct/library identity, live block/privacy flips |
| Service/API | Activation, requested-limit reservation, cache refill, hard-query failure, finite stable cursors, wire compatibility |
| Web/native integration | Public-slug navigation, first-run gating, real action acknowledgement/Undo/refill, error retention, A to B |
| Primary outcome | Real ranker plus client transport opens recovered reading and existing mark-read acknowledgement |
| Regression | Fixed-clock Following/Unread membership/order and current accessibility/token gates |

## 9. Risks and dependencies

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|
| Previously ignored saves recur on a later visit | Medium | Medium | Keep demotion and explicit Not interested; do not repeat within an edition | Product owner |
| Public supply is empty | High in a pre-launch product | Medium | Accepted first-save/caught-up states; no artificial reading corpus | Product owner |
| Public visibility changes while cached | Medium | High | Live checks before response and public-slug access; never owner fallback | Backend owner |
| Additional retrieval increases ranking work | Medium | Medium | Capped scoring, fallback only on exhaustion, query-plan verification | Backend owner |
| Existing installed native builds retain the old first-run gate | High until updated | Medium | Server-compatible response, separate native distribution and acceptance | Release owner |

## 10. Decisions

| ID | Decision | Alternatives | Rationale | Decided by |
|---|---|---|---|---|
| D-1 | Keep first-save onboarding and exclude a starter corpus | Editorial starter reads | Empty first-run onboarding is sufficient | User, explicit reply |
| D-2 | Use personal picks, recovered own unread, then public discovery | Ranking-induced emptiness | Preserve useful reading when normal recommendations run out | User, approved policy |
| D-3 | Preserve Signal Home on web and native; spec only | Redesign or implementation now | User approved behavior and requested cosmic-mode Spec | User |
| D-4 | Require one readable bookmark when safe supply exists; keep finite paging | Full-page padding or repeated scroll | Availability must mean usable reading | User, approved policy |
| D-5 | Activate public fallback only after personal readable supply is exhausted | Sparse-page top-up or public tail for everyone | Smallest scope meeting D-4 | Lead interpretation of approved scope, for final approval |
| D-6 | Use personal signals to order public content, without a hard affinity threshold | Topic-match eligibility gate | Another threshold could recreate avoidable emptiness | Lead, for final approval |
| D-7 | Include public-slug web links for non-own feed cards | Owner-only links | A card that cannot open does not meet the outcome | Required consequence of D-4 |
| D-8 | Reuse aggregate feed logs and existing read_at proof | New item-attribution analytics | Additional analytics are unnecessary for the behavioral change | Lead, for final approval |
| D-9 | Remaining reviews use Sol high | Wait for Claude quota reset | Explicit user model override; remaining review lacks vendor diversity | User |
| D-10 | Use persisted source_url identity; legacy textual variants remain distinct | Canonical backfill | Keep current storage identity without a new data migration | Lead proposal for final approval |
| D-11 | Extend non-own dismissal to matching non-own stored URLs while target exists; own copies stay ID-scoped | ID-only dismissal | Prevent another author reviving the same rejected article without hiding deliberate own saves | Lead proposal for final approval |
| D-12 | Public fallback requires 30-day creation horizon, completed processing and nonblank title/brief | Older or incomplete stranger content | Bound fallback to ready reading; own links do not need AI summaries | Lead proposal for final approval |
| D-13 | Terminate expired For you cursors; last-card acknowledgement requests one fresh head | Automatic continuation rebuild | Keep editions finite and let public fallback activate after personal exhaustion | Lead proposal for final approval |
| D-14 | Adopt §7 copy, existing capture entry and processing-specific pending state | Extra banners and generic emptiness | Preserve current hierarchy and name the actual state | Lead proposal for final approval |

Scope approval does not approve this written revision or authorize product implementation, commit, PR, merge or deployment. After artifact approval, hand off to `/cosmic-mode implement <spec path>` in a fresh session. No tasks breakdown is part of this request.

## 11. Assumptions and open questions

No production usage/latency baseline or live audit is claimed. Prototype records are schema-derived synthetic data, not real-account supply.

**Readiness.** Ready. Rehearsed old/seen recovery, pre-cap guards, limit-one/cache stability, terminal cursors, acknowledged refill/Undo, owner changes, error fidelity and release gates. Editorial preservation checked. No implementation-affecting question remains. Prototype proof excludes backend/native implementation.

**Deferred checks.** Delivery follows §8.9. Inspect production configuration overrides before release; configured seen/window thresholds cannot remove own availability. Future reading-rate observation neither blocks nor changes this contract.

## 12. Glossary

- **Readable bookmark:** non-processing own, followed or reshare card with a usable original or detail route. A pending row, digest or CTA does not meet this feature's minimum.
- **Eligible supply:** content passing the explicit safety, owner-state, quality and time-window rules in §8.4. Passive age and serve limits do not exclude own unread.
- **Edition:** one finite session ordering paged by cursor. A later deliberate refresh can start a new edition and resurface an ignored save.
- **Resurfaced:** eligible own unread excluded by the starting age, serve-count or candidate-cap rules.
