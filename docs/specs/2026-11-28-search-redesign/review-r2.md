# Search implementation review, round 2/3

> Context: **historical** — Independent corrected-feature approval and exact-candidate proof; activation remains separate.

Goal: deliver approved Studio Search across web and native with one global header control as one reviewed feature PR. Merge and deployment are outside this review.

VERDICT: **APPROVE**

All S1–S11 are resolved at the frozen candidate. No new findings were identified in changed behavior. This approves the corrected implementation for the PR-only endpoint. Activation remains unqualified. Required quality, capacity, physical-device and spoken-accessibility proof is not waived.

## Reviewed identity and scope

- Repository `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d`, branch `feat/search-redesign`.
- Original base `ef06f4dcbb5eb13182a1ed27728add881434f888`, tree `931f007fbdadb9f682497326242522f2ccdd5f5c`.
- Prior reviewed candidate `bbccddd2f7b18494c37d16e763cd71f12a8bc747`, tree `4798c39707c1600bc1556aa42bec28dc9f0cb365`.
- Exact reviewed candidate `76e043817afc11b0546d771ec1bcf5f4cec788df`, tree `110f04736816644cc9caae64ef79f57a2a1816fc`.
- HEAD remained the frozen candidate. Source and index were clean before and after review. Unrelated untracked `.Jules/sentinel.md` was excluded and untouched.
- Round 2 of the original cap 3. No budget reset, extension, additional reviewer or subagent. Usage was not exposed.

Read the worker instructions first, then Cosmic skill/harness instructions, AGENTS.md, documentation router, approved r13, relevant prototype states, current implementation, coverage, verification, round-one report, correction record and receipts. Reviewed all changed application, SQL and qualification code since the prior candidate and rechecked the eleven open findings. Preserved prior conclusions for unchanged behavior.

Input SHA256 values:

| Input | SHA256 |
| --- | --- |
| Approved r13 | `7d63b8f9309d9d6db9ddd6efe43b45bfa3a92b21cbcce00fb289cfc2e7022371` |
| Studio prototype | `d6d4a13496da422cff5c2854ce890c2a8d0cda2aed2ebaeedbd665a9d8312bbb` |
| Round-two brief | `f468335ec391dd05a6a74998261dafda7d67e8ff584df128cde2480c131be51a` |
| Input review ledger | `8f11a8ad75eda9c8dfea96741a361072cdf010d2fde28c5da2ab397c4510695c` |

## Stable findings

### S1 [blocker] Resolved

FR-1/3/16, AC-FR-1, §8.4 Navigation, S-2/S-3 default.

[Fresh route initialization](../../../apps/web/lib/search/session.ts#L853) replaces the complete state. Optional old intent, page, answer and errors cannot survive initialization. Recorded-route return has a separate replacement branch and retains deliberate state/place.

Reviewer-run state and DOM suites pass the populated-answer → leave → fresh header route case, blank filter Apply and recorded-route restoration. The supplied real Next receipt independently shows blank draft, zero completed answers and a changed route ID after Home → touch header entry. No Find/Ask restart is inferred from a fresh idle entry.

### S2 [blocker] Resolved

FR-12/13, NFR-4, T-5, §8.4 Ask stream, E-9, S-6.

[Web reconciliation](../../../apps/web/lib/search/stream.ts#L141) and [native reconciliation](../../../apps/mobile/lib/search-v2.ts#L102) track validated emitted citations and require exact, duplicate-free terminal accounting for done and error. Answered requires meaningful cited prose. Abstained cannot follow cited prose. Unicode letters/numbers qualify; marker-only and punctuation-only deltas fail.

Reviewer-run decoders and controller tests pass contradictions, missing/duplicate/unused numbers, empty answered, cited abstention, error omissions, legitimate pre-source errors and valid Unicode prose. Corrupt terminals are rejected before admission. Earlier attributed prose remains incomplete rather than becoming a successful answer.

### S3 [blocker] Resolved

FR-17/22, T-6, E-7, §8.4 History, §8.6 deletion failure, S-4/S-9.

[Native removal](../../../apps/mobile/lib/search-history.ts#L154) advances generation and quarantines synchronously. Namespace reads are inside the protected operation. Pending-purge markers survive failed reads/writes when storage permits. Only current-generation acknowledgement lifts quarantine. The controller hides all recents while deletion is pending and keeps owner-bound Retry.

Reviewer-run history/controller/provider tests pass read and write failures, reload/reentry, stale dispatched commits, old acknowledgement versus newer failure, successful removal retaining other records and continued Find without recents. Owner changes still reject late admission.

### S4 [blocker] Resolved, including stale CLI selection

FR-6, NFR-5, T-8, A-4, D-18, §8.2 positive controls, §8.9 qualification.

[Qualification](../../../scripts/search-release/qualify.ts#L220) recomputes and requires development Related recovery at the selected threshold before existing held-out checks. Lowest precision-passing selection remains unchanged. [Judge-only selection](../../../scripts/evaluate-search.ts#L124) requires the same development control and [removes a stale frozen selection](../../../scripts/evaluate-search.ts#L141) when current controls fail.

Reviewer executed the real CLI regression with an existing frozen file. Development precision 1/recovery 14/20 fails despite passing held-out recovery. Qualification rejects it; both fresh and existing-file judge-only cases leave no selection file and record failed development metrics. Eight calibration/qualification/readiness tests pass. Synthetic unit signatures and judgments are test inputs, not acceptance evidence.

### S5 [blocker] Resolved

FR-9/11, T-4/T-5, §8.4 original provenance, S-6/S-7.

[SQL origin classification](../../../supabase/migrations/20261204000000_search_v2.sql#L93) and the [private-original predicate](../../../packages/shared/src/services/bookmark.processor.service.ts#L390) admit complete validated `lightpanda` originals without renaming provenance. Partial, YouTube and X exclusions remain.

Inspected the stored-source Search/Ask regression and private Lightpanda whole-generation regression. The serial real-DB coupled receipt passes 174 tests across six suites. It includes extracted-article labels, original-only source admission, retained actual provider, valid generation publication and preserved private-reader behavior. These database tests were read, not rerun against reserved DB5458/5461.

### S6 [blocker] Resolved

FR-5/15, NFR-4, T-4, §8.4 writer fences and source_conflict.

[Processor captures](../../../packages/shared/src/services/bookmark.processor.service.ts#L366) retain expected owner and original URL. A replacement fence is checked before assignment. Initial processing is fenced. [Capture admission](../../../packages/shared/src/repositories/search-projection.ts#L31) checks expected owner/URL before projection mutation, and finalization checks URL as well as owner/source version.

[Fetched storage](../../../packages/shared/src/repositories/bookmark.repository.ts#L488) locks current rows and validates owner/URL/source UUID before body or metadata writes. It preserves current owner title, note and private description and rebuilds current projection atomically. This corrects the inherited pre-finalizer fetched-write limitation identified in round one.

Reviewer directly executed the current processor with a held fetch and in-memory adapters for owner transfer and URL replacement. Both throw SearchWriterSourceConflict. Recapture still requests owner-a/original URL; terminal settlement uses the original A fence. The replacement row receives no terminal mutation. Supplied real-DB tests additionally hold actual fetches across transfer, URL change and source replacement and assert exact unchanged current bookmark/source rows. All four pass, as does same-source metadata preservation. No database mutation was performed by this reviewer.

### S7 [should] Resolved

FR-11/14, T-12, §8.4 capability TTL, S-2/S-3/S-6.

[Web capability cache](../../../apps/web/lib/search/session.ts#L233) has owner-memory timestamps and 60-second expiry. Find, reentry and visible refocus revalidate. Expired/failed capabilities cannot retain ready state. Unavailable and failed responses expose explicit availability Retry. [Ask readiness await](../../../apps/web/lib/search/session.ts#L594) retains owner/epoch/attempt/intent checks and starts no automatic Ask.

Reviewer-run tests pass indexing → ready recovery after Find, expiry, fresh/recorded reentry, held old-owner response rejection, failed-cache recovery and readiness-await intent changes. DOM tests cover explicit recovery controls.

### S8 [blocker] Resolved

FR-3/13, E-1, §8.6 Blank/Clear, S-4/S-6.

[Native draft editing](../../../apps/mobile/lib/search-controller.ts#L169) sends normalized blank directly through clear. It aborts active work, invalidates attempts and removes intent/rows/answer/preview while retaining deliberate filters.

Reviewer-run tests pass natural deletion during held Find/Ask and reject late rows/events. Supplied current-JS iOS and isolated Android receipts show an active Ask before deletion and idle with no stale rows/answer afterward. Simulator/emulator evidence remains distinct from physical acceptance.

### S9 [blocker] Resolved

FR-9/12, NFR-4, E-6, §8.6 evidence rejection, S-4/S-7.

[Native preview rejection](../../../apps/mobile/lib/search-controller.ts#L479) records rejected tokens in the active owner/intent state and prevents redispatch. Rows suppress rejected quotes. Source passage admission also filters those tokens without changing source numbers. Fresh cursor-free Find clears rejection and closes old preview/answer while preserving unsent draft/scope. Save recognition and normal Open remain available.

Reviewer-run controller and actual composition tests pass CHANGED/EXPIRED row/source reopen, zero rejected-token network retry, Refresh with new anchor/revision/token, transient valid-token Retry and late old-intent rejection. No fresh evidence is substituted into old numbered citations.

### S10 [blocker] Resolved

FR-7/18, §8.4 canonical tag scope/offline Find, S-4/S-5.

[Offline tag matching](../../../apps/mobile/lib/search-offline.ts#L59) and vocabulary normalize cached tags with NFC/lowercase. Reviewer-run tests pass case variants and composed/decomposed Unicode with retained deliberate scope and canonical deduplicated facet IDs.

### S11 [blocker] Resolved

§8.8 failure-rate alert, production registration prefix.

[Response accounting](../../../apps/api/src/routes/search-v2.ts#L47) recognizes Search routes beneath the production prefix and retains once-per-request accounting.

Reviewer ran the actual Fastify real-HTTP prefixed regression without a database. Its 101 requests produce 60 HTTP503 and 41 HTTP429 responses and exactly one alert at 100 requests/60 failures. The exact-candidate Linux transport receipt also passes this case. No query/filter values enter the alert.

## Verification and preserved coverage

Reviewer-run checks at the frozen candidate:

- Web Search state, stream and actual DOM suites passed 54 tests across three files, exit 0. React act warnings remain.
- Native command intended to select Search suites used Jest's unsupported plural selector and expanded to the full suite. It completed with 478 passed, two existing skipped tests and 48 passed suites, exit 0. Search controller/history/offline/decoder/provider/composition cases are included. Mock logs and React act warnings remain.
- Calibration, qualification and readiness passed eight tests/41 assertions, exit 0. The real judge-only CLI existing-file case passed.
- Production-prefixed API HTTP regression passed one test/four assertions, exit 0, with fake local authentication/service and no database.
- Two direct current-processor held-fetch probes passed owner and URL fence assertions with in-memory adapters.
- All nine committed files listed by the correction manifest and verification index were independently SHA256-checked and matched.

Read the serial backend/build receipts and their test source instead of rerunning truncating suites. Shared 627, API 449, worker 49 and coupled 174 pass. Generated pipeline, eight-workspace compiler, scripts types and web production build pass in supplied logs. Public TypeSpec/generated client shapes did not change in this correction round. No generated SDK hand edit is proposed.

Prior review coverage remains applicable for all FR-1–22/ACs, NFR-1–5, E-1–11, S-1–9 and §8 contracts outside changed behavior. This round closes the affected fresh-entry, stream, writer/provenance, availability, history, offline and evidence-recovery conclusions above. Existing ranking, cursor/source tokens, privacy, legacy compatibility, cancellation/bounds, reader return, staged filters and header-only entry conclusions are preserved. No new architecture layer or guard was found unnecessary with evidence.

Baseline-only lint limitation remains the unchanged unused `url` in `save-summary-quality.test.ts:253`.

## Exact-image evidence and required activation holds

Inspected the concurrently completed final-image receipts. Both build logs finish successfully. [Image identities](evidence/review-r2/linux-76e04381-image-identities.txt), [API health](evidence/review-r2/linux-api-76e04381-health.json) and [worker health](evidence/review-r2/linux-worker-76e04381-health.json) bind the full candidate `76e043817afc11b0546d771ec1bcf5f4cec788df`.

- API image manifest digest `sha256:6ca3385c2508c21665f8150d50229e08297cda488d3577aa8b0c05b4a621e754`.
- Worker image manifest digest `sha256:da56088c40def246bfb342c9b9036e4e0709250572a77325c3e3c04f0db4f9ae`.
- [Exact-image transport](evidence/review-r2/linux-76e04381-transport.log) passes nine tests/216 assertions. It records actual held auth, PostgreSQL and model cancellation and retains privacy/limiter/failure-window coverage.
- Initial worker smoke invocation failed because the script was absent from the runtime image. The corrected [stdin invocation](evidence/review-r2/linux-worker-76e04381-browser-stdin.log) records all eight actual browser smoke cases passing. The initial invocation is not counted as passing evidence.

These are inspected owner receipts, not reviewer-built images or production deployments. Earlier bbccddd2 image evidence is not used as final-candidate proof.

The actual registered policy remains inactive with an empty corpus hash. Failed synthetic development recovery 14/20 still fails the required 18/20 control. Accepted human grounding, frozen held-out qualification and real attributed-prose timing remain absent. Existing controlled broad Find timing is degraded/limited semantic work, not successful broad semantics. Physical iOS/Android through the actual proxy and spoken VoiceOver/TalkBack/web-screen-reader proof remain absent. Candidate quality, capacity and release requirements remain required.

Reinspected runtime policy and publication enforcement. The changed qualifier now enforces development controls. Readiness rejects inactive policy and missing qualification gates. Web publication requires attested same-SHA backend readiness before registry publication. No human ratings, passing policy, qualified receipt, activation, release exception or deployment authority was invented. The PR-only verdict does not close overall activation/acceptance.

## Review accounting

S1 resolved; S2 resolved; S3 resolved; S4 resolved including stale CLI selection; S5 resolved; S6 resolved; S7 resolved; S8 resolved; S9 resolved; S10 resolved; S11 resolved. No still-open implementation finding and no new finding.

Prove It Works changed the evidence choice to current-module tests, actual HTTP and held-fetch execution, plus inspection of final-image receipts. Unslop and technical-writing kept this report tied to triggers, source and proof limits. The separately completed comment-only pass is not treated as implementation approval; no additional comment worker was started.

No source edits, repository documentation edits, commits, pushes, PR operations, database mutations, device operations, user questions or external messages occurred. Tests created and removed their own temporary qualification fixtures. This report is the only reviewer-created deliverable. The input ledger remains unchanged for the Lead to record round-two approval.
