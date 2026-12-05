# Search whole-feature review, round 1/3

> Context: **historical** — Independent Search review at bbccddd2; findings require correction and recheck.

Goal: fix cross-platform Search with the approved global header-only Studio experience.

VERDICT: **CHANGES REQUESTED**

Reviewed base `ef06f4dcbb5eb13182a1ed27728add881434f888` and candidate `bbccddd2f7b18494c37d16e763cd71f12a8bc747` on `feat/search-redesign`. HEAD remained the candidate throughout this review. Base tree is `931f007fbdadb9f682497326242522f2ccdd5f5c`; candidate tree is `4798c39707c1600bc1556aa42bec28dc9f0cb365`. The only untracked repository file was unrelated `.Jules/sentinel.md`, which was excluded and untouched.

One reviewer, GPT-6.1 Sol through Codex at high effort. Ledger was 0 prior rounds, this is round 1 of the default 3 total. No extension or reset. Usage was not exposed. No source/document edits, agents, questions, commits, pushes, PRs, watches or deployments. This report is the only task artifact written by the reviewer.

Contract inputs inspected:

- Approved r13 spec SHA256 `7d63b8f9309d9d6db9ddd6efe43b45bfa3a92b21cbcce00fb289cfc2e7022371`.
- Studio prototype SHA256 `d6d4a13496da422cff5c2854ce890c2a8d0cda2aed2ebaeedbd665a9d8312bbb`. Inspected the Studio/header amendments and relevant state/interaction implementations; embedded binary font/image data was not treated as application code.
- Final reviewer brief SHA256 `9bd2be540519d516276a016cd89bdfc847edf8c5d49c2272ae98cb5e2cb05608`.
- AGENTS.md, documentation router, current implementation/coverage/verification, TypeSpec, coupled source/projection/chunk/processor boundaries, API and legacy compatibility, web/native controllers/adapters/compositions, evaluation/capacity scripts and qualification/readiness/publication workflows.

## Findings

All findings are open. A blocker denotes a required case that behaves incorrectly, including explicitly required failure behavior. Findings do not authorize activation.

### S1 [blocker] Fresh web entry retains the previous intent and answer

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/web/lib/search/session.ts:768`.

Criteria: FR-1, AC-FR-1, FR-3, FR-16, §8.4 Navigation and ownership, S-2/S-3 default.

Trigger: submit a Search, leave it for Home/Library, then enter Search through the header with a new route ID and no query. `enterRoute` calls `patch({...empty(...)})`, but `patch` merges into the previous state and `empty` omits optional fields. The previous `intent`, `page`, `answer` and errors survive. The view uses `state.intent`, so it renders the previous query/answer instead of idle recents. Applying a filter silently searches that previous query while the input remains blank.

Evidence: direct execution of the candidate SearchSession with an in-memory API produced `{draft:"",phase:"idle",intent:{query:"previous private idea",...},answer:{phase:"stopped",...},pageRetained:true}` after `leaveRoute(0); enterRoute("new-header-entry", "")`. Filter Apply then produced an intent for `previous private idea` with `archive:"archived"`, still with a blank draft.

Smallest fix: replace the state when initializing a fresh route, preserving only the explicitly allowed owner/auth/connectivity/history/capability fields, or explicitly clear every transient optional field. Preserve the separate recorded-route restoration branch. Add a fresh-entry regression after a populated answer, including Apply without a new query.

### S2 [blocker] Both decoders accept contradictory or empty successful terminals

Files:

- `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/web/lib/search/stream.ts:137`.
- `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/lib/search-v2.ts:193`. Its earlier error branch at line 126 has the same accounting gap.

Criteria: FR-12, FR-13, AC-FR-12/13, NFR-4, T-5, §8.4 Ask stream, E-9, S-6.

Trigger: receive valid start/sources, a delta citing `[1]`, then `done {outcome:"answered",usedSourceNumbers:[]}`. Both decoders only check that listed terminal numbers belong to the offered sources; they never reconcile the terminal set with emitted markers. They also accept start/sources followed directly by answered with no delta. The controllers label these streams complete. An abstained terminal after cited prose can likewise pass.

Evidence: executed both actual candidate decoders with these frames. Web returned successfully with received events `[start,sources,delta,done]` for contradictory accounting and `[start,sources,done]` for empty answered. Native AskDecoder accepted both and `end()` succeeded. Existing framing suites test invalid source membership and repeated sources, but not these contradictions.

Smallest fix: track the set of validated emitted citations and whether meaningful cited prose was emitted. Require exact, duplicate-free terminal accounting; answered requires cited prose, abstained requires none. Apply the same checks to error terminals while preserving legitimate errors before sources. Classify contradictions as STREAM_INVALID and retain earlier attributed text as incomplete.

### S3 [blocker] A native removal read failure leaves history outside quarantine

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/lib/search-history.ts:156`.

Criteria: FR-17, AC-FR-17, T-6, E-7, §8.4 History and §8.6 History deletion failure, S-4/S-9 history recovery.

Trigger: Remove one recent search while AsyncStorage's namespace read rejects. The read occurs outside the try/catch, and `remove` does not synchronously quarantine the namespace. No pending-purge marker is written. Once storage works again, `load` admits the original record despite failed deletion.

Evidence: executed the candidate history module against in-memory AsyncStorage with one namespace-read failure. Remove rejected with `read failure`; `quarantined(owner)` was false, the marker was absent, and subsequent `load(owner)` returned the rejected `sensitive prior query` record.

Smallest fix: quarantine synchronously when removal starts, include the read and write in the protected deletion operation, and acknowledge/unquarantine only the current deletion generation on success. Persist pending deletion when possible and retain owner-bound Retry on any read/write failure. Test failed reads as well as failed writes.

### S4 [blocker] Qualification does not enforce development Related recovery

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/scripts/search-release/qualify.ts:220`.

Supporting boundary: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/packages/shared/src/services/search-evaluation.ts:111`.

Criteria: FR-6, NFR-5, T-8, A-4, D-18, §8.2 Calibration positive controls, §8.9 fail-closed qualification.

Trigger: the lowest precision-passing development Related threshold recovers only 14/20, while held-out at that threshold passes. `chooseRelatedThreshold` deliberately selects on precision alone, which matches the selection rule. `qualify` checks that selection and then only checks held-out `semanticMetrics.pass`. It never checks the required development recovery positive control. Signed evidence and passing unrelated gates would not make the automatic quality check reject this failure. The judge-only evaluator also writes a frozen selection without checking development Related recovery.

Evidence: an in-memory 120-query split executed through the actual selection/metric functions returned threshold -1, development `{precision:1,recovered:14,pass:false}`, and held-out `{precision:1,recovered:20,pass:true}`. Those results satisfy the current Related selection equality and held-out checks. No qualification artifact or human signature was created. The actual committed development receipt independently records recovery 14/20, explicitly failed.

Smallest fix: keep lowest precision-passing threshold selection, but require development `semanticMetrics(..., selectedThreshold, "development").pass` before freezing/qualifying the policy, as well as the existing held-out pass. Add a negative test for precision-pass/recovery-fail development with passing held-out.

Current runtime policy is inactive, so this is an incomplete future qualification check, not a claim that activation occurred or that today's closed publication gate was bypassed.

### S5 [blocker] Validated Lightpanda articles are classified as non-article

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/supabase/migrations/20261204000000_search_v2.sql:93`.

Coupled caller: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/packages/shared/src/services/bookmark.processor.service.ts:387`.

Criteria: FR-9, FR-11, AC-FR-11, T-4/T-5, §8.4 original article classification, S-6/S-7.

Trigger: the current scraper successfully recovers an ordinary public article through Lightpanda. It persists `extraction.status:"complete", provider:"lightpanda"`. The new source trigger's extracted-article allowlist omits lightpanda, so it writes `search_origin:"non_article"`. Search labels its evidence Stored content, and Ask excludes it even with a valid current embedding generation. The private-original predicate repeats the omission.

Evidence: the current default pipeline installs Lightpanda first in `web-scraping.service.ts:55`; its validated renderer result preserves `rendered.provider` at line 158. `lightpanda.service.ts:306` returns provider lightpanda. The existing current-main scraper regression at `web-scraping.service.test.ts:165` explicitly verifies that a successfully recovered actual article retains lightpanda provenance. The migration allowlist contains direct/rendered/readability/firecrawl/puppeteer/article, not lightpanda. No live DB classification was fabricated.

Smallest fix: classify validated Lightpanda article extraction consistently in the SQL origin rule and the private-original predicate, while retaining YouTube/X/non-article exclusions. Add a real stored-source generation/Search/Ask regression using the actual provider name. Do not rename its provenance to a different provider to satisfy the test.

### S6 [blocker] Re-capturing the worker fence can authorize A's finalizer for B

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/packages/shared/src/services/bookmark.processor.service.ts:414`.

Related paths: `repositories/search-projection.ts:55` captures the row's current owner; `bookmark.processor.service.ts:632` settles failures using the replacement fence.

Criteria: FR-5, FR-15, AC-FR-5/15, NFR-4, T-4, §8.4 all-writer owner/source fences and source_conflict behavior.

Trigger: A's process starts and captures A's fence. Ownership transfers to B during fetch. The new re-capture replaces the fence with B's current owner/source/enrichment revisions. The subsequent `findByIdAndUser(id,A)` fails, but the catch settles using B's fence. `finalizeSearchWriter` now sees a matching B owner and can mark B's current bookmark failed for A's old run instead of treating it as source_conflict and publishing nothing.

Evidence: executed the actual candidate BookmarkProcessorServiceImpl with a held/fake fetch boundary and deterministic service/reporter adapters. Captured fences were owner-a then owner-b; process threw `Bookmark not found: save`, and its terminal call used `fenceOwner:"owner-b",currentOwner:"owner-b",status:"failed"`. The real finalizer's owner comparison therefore accepts that replacement fence. This reproduces the new orchestration defect independently of DB fixtures.

Smallest fix: keep the process's expected owner immutable across every fence re-capture, verify it before assigning a replacement fence, and use the original A-bound fence on conflict settlement. Cover transfer during fetch, not only transfer after a separately captured finalizer fence. Do not set B's processing/projection state on this path.

Base limitation: ensureScrapedContent also writes fetched body/metadata by ID before the later fence check; that inherited write path remains outside the new all-writer protection and needs a conditional pre-fetch owner/source fence to meet the approved contract.

### S7 [should] Web capabilities never expire or refresh after indexing changes

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/web/lib/search/session.ts:214`.

Criteria: FR-11, FR-14, T-12, §8.4 capability memory TTL of at most 60 seconds, S-2/S-3/S-6 availability recovery.

Trigger: Search mounts while the owner's original passages are indexing, so capabilities say Ask unavailable. Indexing completes and subsequent Find succeeds, but Find/fresh route/refocus never refresh capabilities and there is no expiry timestamp. The UI keeps Ask disabled indefinitely. The inverse retains an old ready capability through a disable, with recovery deferred to a failed request.

Evidence: candidate SearchSession execution returned initial `{find:"limited",ask:"unavailable",reason:"indexing"}`. The API stub was then changed to ready and a new Find completed, but capability request count did not advance and the snapshot still reported Ask unavailable. Source has only owner initialization and explicit Retry availability calling loadCapabilities; a successful unavailable capability is not an error and exposes no such Retry.

Smallest fix: timestamp owner-memory capabilities, revalidate on Search use when expired and after relevant successful refresh/reentry, and expose deliberate availability recovery when unavailable. Keep owner/attempt fences and avoid automatic paid Ask.

### S8 [blocker] Deleting the native draft to blank does not cancel or enter idle

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/lib/search-controller.ts:167`.

Criteria: FR-3, FR-13, E-1, §8.6 Blank/Clear, S-4/S-6.

Trigger: select/delete all query text while Find or Ask is active. The TextInput calls `controller.draft("")`, which only updates draft; prior intent/results and active paid Ask remain. Once blank, the clear icon also disappears. Idle/cancellation occurs only if the person submits the blank form separately.

Evidence: executed the candidate controller through a completed Find and held Ask, then `draft("")`. Snapshot remained `phase:"ready"`, retained intent query `article`, and Ask remained `starting`. Web already clears on normalized blank in its equivalent draft path.

Smallest fix: route normalized blank native draft changes through existing `clear()`, preserving deliberate scope. Test natural text deletion during held Find/Ask, not only pressing the Clear control.

### S9 [blocker] Native rejected evidence stays visible and can be requested again

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/lib/search-controller.ts:521`.

Renderer: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/components/search/SearchUI.tsx:183`.

Criteria: FR-9, FR-12, NFR-4, E-6, §8.6 rejected quote removal/no rejected-token retry, S-4/S-7.

Trigger: Preview match gets EVIDENCE_CHANGED/EVIDENCE_EXPIRED. The controller removes that token only from answer source passages. It leaves the row's rejected quote intact and stores no rejected-token set. Close Preview and the old quote still displays in Search. Reopen the same hit and the exact known-rejected token is dispatched again.

Evidence: candidate controller execution with an evidence endpoint returning EVIDENCE_CHANGED retained hit text `Old rejected quote` after closing Preview. Reopening sent the same rejected-token twice. SearchRow unconditionally renders `hit.evidence.text`. Existing test checks only that the preview's evidence is absent.

Smallest fix: retain an owner/intent-bound rejected-token set until fresh Find, suppress rejected row quotes and prevent re-dispatch. Preserve the save recognition/Open action and provide cursor-free Refresh for the current committed intent while retaining unsent draft. Keep old numbered citations bound to their run.

### S10 [blocker] Offline native tags do not follow the canonical filter rule

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/mobile/lib/search-offline.ts:58`.

Criteria: FR-7, FR-18, AC-FR-18, §8.4 NFC/lowercase exact tag scope and offline preserved filters, S-4/S-5 offline.

Trigger: an owner save has tag `Important`, while the online owner-wide facet/committed scope uses canonical `important`. Online snapshot matching folds saved tags, but offline matching uses raw Array.includes. The same cached save disappears when the device goes offline. Offline facet vocabulary also emits raw variants.

Evidence: executed actual offlineFind against an owner-validated cached title `Saved idea` with cosmicTags `["Important"]`. Canonical scope tag `important` returned 0 hits; raw scope `Important` returned 1. Current online snapshot explicitly NFC/lowercase-normalizes every saved tag.

Smallest fix: use the same NFC/lowercase fold for cached tag matching and facet deduplication/IDs. Test case and composed/decomposed variants with a deliberately retained online scope.

### S11 [blocker] Production route prefix prevents HTTP failure-rate recording

File: `/Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/feat-search-redesign-0601978deaab7f4d/apps/api/src/routes/search-v2.ts:47`.

Criteria: §8.8 required failure rate alert above 5% over at least 100 requests/5 minutes.

Trigger: normal production query/capability/facet/evidence HTTP outcomes. The onResponse hook requires routeOptions.url to start `/search/v2/`, but production registers Search with `/api/v1` at `apps/api/src/index.ts:78`. Its routeOptions.url starts `/api/v1/search/v2/`. These responses never enter the failure window; only the separately wired hijacked SSE finish path records outcomes. Existing meter/transport tests use unprefixed routes.

Evidence: ran actual Fastify/registerSearchV2/registerRateLimiting over an ephemeral local HTTP listener with the production prefix and fake auth/service, without a DB. 101 requests yielded 60 HTTP503 and 41 HTTP429, route `/api/v1/search/v2/query`, 60 search_failed events and zero search_failure_rate_alert events. The listener was closed. An initial inject-based probe hit Bun/light-my-request ERR_HTTP_HEADERS_SENT and was terminated; only the successful real-HTTP reproduction is used as evidence.

Smallest fix: match the registered Search route independent of its deployment prefix, or attach recording to the scoped routes directly. Keep once-per-request recording for normal and hijacked responses. Add a production-prefix HTTP regression reaching the 100-request window.

## Coverage and verification accounting

This is a full round, not a changed-lines-only recheck. No additional approval follows from the paths without a finding.

| Requirements | Review result |
| --- | --- |
| FR-1/AC-1 | S1 fresh entry failure. Global default scope itself includes Archive. |
| FR-2/AC-2 | Header-only controls, literal launcher, URL lookup-only, shortcut and single-target hit paths inspected. |
| FR-3/AC-3 | Draft/committed Apply inspected; S1 and S8 remain. |
| FR-4/AC-4 | Scoped canonical metadata/note/full body and authoritative dirty fallback inspected against DB cases. |
| FR-5/AC-5 | Projection rebuilds/triggers/generation publication inspected; S6 remains. |
| FR-6/AC-6 | Exact scoped save dedup/threshold/RRF inspected; S4 qualification remains. |
| FR-7/AC-7 | Descendants, owner-wide facets, paths, staged filters inspected; S10 offline tag mismatch. |
| FR-8/AC-8 | Authenticated cursor, Float32 carry, unchanged identity, later-page retry/revision recovery inspected. |
| FR-9/AC-9 | Unicode excerpt windows, recognition and provenance inspected; S5/S9 remain. |
| FR-10/AC-10 | Separate Preview/Open and normal reader routes inspected; local diagnostic return evidence is bounded below. |
| FR-11/AC-11 | Explicit committed article-only Ask inspected; S5/S7 remain. |
| FR-12/AC-12 | Numbered sources/current evidence binding inspected; S2/S9 remain. |
| FR-13/AC-13 | Retry/new run, stop/background and server terminal paths inspected; S2/S8 remain. |
| FR-14/AC-14 | Honest complete/limited/failed/zero states inspected; S7 availability recovery. |
| FR-15/AC-15 | Owner/epoch/token/attempt/sheet/stream boundaries inspected; S6 remains. |
| FR-16/AC-16 | Recorded route and native reader place restoration inspected; distinct fresh entry fails S1. |
| FR-17/AC-17 | Bounded owner-local history, deletion generations and sign-in purge inspected; S3 remains. |
| FR-18/AC-18 | Native cached metadata/web retained intent, missing metadata and reconnect paths inspected; S10 remains. |
| FR-19/AC-19 | Named controls, IME/focus/phase announcements/reduced motion and available render receipts inspected; spoken/physical acceptance open. |
| FR-20/AC-20 | Adjacent desktop composition, reachable touch/native results, full-height route and Back/sheet controls inspected. |
| FR-21/AC-21 | TypeSpec/generated inputs, Unicode/request/page/frame/output/time/rate bounds inspected; blank handling S8. |
| FR-22/AC-22 | Unknown/lost auth, owner-bound restoration, explicit native reauth and history quarantine inspected; S3 remains. |

NFR-1 serialization/bounds and NFR-3 real held-transport/limiter receipts were inspected. NFR-2 remains bounded degraded-Find evidence with real attributed-prose qualification open. NFR-4 has S2/S6/S9 failures. NFR-5 and G-1/G-3 remain unqualified and S4 is a protocol gap. G-2 controlled unchanged-identity receipts were inspected. All E-1 through E-11 were traced to their corresponding core/client recovery paths; E-1, E-6, E-7 and E-9 have findings above. S-1 through S-9 compositions and applicable state families were reviewed, with the affected default, stream, preview, history and offline states identified in findings.

Reviewer-run checks:

- Focused existing web Search state/stream/transport/telemetry and actual DOM suites completed with exit 0. React act warnings were emitted. Tests do not cover the reproduced failures.
- Focused existing native Search controller/transport/history/offline/provider suites passed 32 tests across 5 suites. React act warnings were emitted.
- Direct candidate-module in-memory probes reproduced S1/S2/S3/S4/S6/S7/S8/S9/S10. S5 is the exact current scraper-provider/SQL-origin contract mismatch. S11 used actual local HTTP with production registration prefix and fake service/auth.
- No truncating backend suite, shared DB mutation or hosted request was performed. The supplied full-suite/build receipts were read rather than rerun against another owner's database.
- git diff --check reports generated SDK trailing whitespace and two evidence-file blank lines. These are formatting observations, not approval blockers or a reason to hand-edit generated output.

## Exact-image and activation proof limits

Read the final updated owner report and raw exact-image files. The identity receipt names API image `sha256:1a7eca2535575b5c0ff39cebe387e01ed5454a527440b569f9db4d4202888854` and worker image `sha256:2a65f0316e6f8b2b872205c732e5a367277304e6aad3cac0e45ede81bcb3b396`; both OCI labels and saved fresh health responses name full candidate `bbccddd2f7b18494c37d16e763cd71f12a8bc747`. Exact-image transport log has 8 pass/0 fail/212 assertions, and worker browser log has eight PASS receipts. This reviewer inspected the receipts, did not rebuild or deploy the images, and did not infer final native distribution evidence from them.

The seven capacity-manifest file hashes were independently recomputed and matched. Both standard and larger raw observation arrays contain 100 HTTP200 responses, consisting of 50 broad limited/semantic-failed and 50 narrow complete/semantic-ok responses. Five runs and reported p95 ranges accompany the supplied 2,818ms/2,825ms numbers. Broad timing is degraded Find, not successful broad semantic retrieval; exact broad semantic work exceeded the arm deadline. Larger data is synthetic, not proof of the unknown largest production owner. Provider batches contain unavailable/abstained outcomes and do not qualify the 8s attributed-prose target.

The current registered policy remains inactive, with an empty corpus hash. The publication workflow requires a same-SHA attested backend receipt before image publication and therefore preserves the prior web deployment when receipts are absent. The failed development recovery, absent accepted held-out/human grounding, physical iOS/Android proxy and spoken VoiceOver/TalkBack/web-screen-reader evidence remain open. S4 must be corrected before the qualification protocol can be trusted to enforce both splits. No human ratings, signatures, physical evidence, qualified publication receipt or release authority was invented.

Baseline-only known lint limitation: unchanged save-summary-quality.test.ts:253 has the documented unused `url` error.

Principles read and applied: Prove It Works changed this review from relying on green summaries to executing candidate state/decoder/history/HTTP boundaries. Explain the Number and benchmark-checklist kept broad degraded timing separate from completed semantic work and preserved missing real-prose/quality evidence. Unslop kept findings concrete and tied to triggers rather than style preferences.

## Review ledger

| ID | Severity | Round 1 outcome |
| --- | --- | --- |
| S1 | blocker | Open |
| S2 | blocker | Open |
| S3 | blocker | Open |
| S4 | blocker | Open |
| S5 | blocker | Open |
| S6 | blocker | Open |
| S7 | should | Open |
| S8 | blocker | Open |
| S9 | blocker | Open |
| S10 | blocker | Open |
| S11 | blocker | Open |

No nits require a new round. The next review should preserve this ledger and inspect fixes/open findings against the same base and an explicitly named new candidate. This verdict grants neither implementation completion nor merge/deployment authority.
