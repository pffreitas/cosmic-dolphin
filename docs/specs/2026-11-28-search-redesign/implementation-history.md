# Search implementation history

> Context: **historical** — Dated approval, source and execution receipts; current state is in implementation.md.

## 2026-12-04 — Approval and branch setup

Paulo approved the currently displayed Studio/header-only design and requested cosmic-mode implementation. The frozen r12 contract review covered all 22 FRs and 45 audit findings. R13 consolidates Studio, the explicitly requested sole header entry, and the separate implementation grant. The spec-stage council ledger was 3/3 plus one expressly authorized focused Designer correction; it remains closed and preserved. It is not silently reset as an implementation review.

Approved r13 SHA: 3c64bd5b1e382a9d7f7b3bd35cfcace408cd53023a2a77bccc07dadeed369763. Consolidated prototype SHA: d6d4a13496da422cff5c2854ce890c2a8d0cda2aed2ebaeedbd665a9d8312bbb. The consolidation passed 13 HTML checks across four frames. Earlier comparison passed 161 interaction and 80 header/navigation checks. These are UI simulations, not runtime retrieval, native transport, accessibility or release proof.

T3 moved this thread from the original feat/landing-page checkout at 775674e33316acd807d08ec41c21cea2be20a81e into feat/search-redesign from origin/main at ef06f4dcbb5eb13182a1ed27728add881434f888. The original work remained untouched. The new worktree began with one pre-existing untracked .Jules/sentinel.md; preserve it. Setup was disabled. Only the approved feature artifacts and earlier task-owned audit were copied. Current main includes newer worker, abort, capture, reading and deployment boundaries; inspect them rather than copying old implementation files.

Implementation review uses the current sol-loop default of three rounds. Extend to five only when its evidenced security, permissions, auth, data-loss or state/concurrency condition applies, with the reason recorded. Reuse that ledger through PR fixes. No review has run and no product code is implemented yet.

Documentation lifecycle banners were aligned with current-main tooling before the initial commit. Requirements and prototype behavior are unchanged. Current r13 spec SHA after that metadata-only alignment: 7d63b8f9309d9d6db9ddd6efe43b45bfa3a92b21cbcce00fb289cfc2e7022371.

## 2026-12-04 implementation route and setup

The initial Opus 5.5/Claude Code/xhigh owner failed before code execution with a five-hour usage limit. Paulo explicitly approved GPT-6.1 Sol through Codex at high for the implementation owner and code workers. A fresh owner started; independent final Sol review remains required. This override does not reopen the design ledger.

Pinned Bun 1.3.11 dependencies, existing TypeSpec compilation, API-client build and shared build passed. Task-owned container `cosmic-search-redesign-db-0601978d` exposes loopback port 5458; all 36 base migrations and the disposable marker were applied. The isolated reset override was used only for this verified different local port. The code owner exclusively holds this database until handover; shared infrastructure was unchanged. Available iOS and Android devices were inventoried without opening any claim.

## 2026-12-04 blocking gate and evaluation input

Lead inspected logs for full TypeSpec/client generation, 8/8 disposable DB core tests and 2/2 real authenticated HTTP walking tests (13 assertions). The database and isolated auth transport are real fixture boundaries, not hosted/native/model proof. Two disjoint Sol 6.1/Codex/high app lanes began only after this gate; core retains DB ownership.

Independent synthetic quality input was frozen before results at SHA256 `9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37`: 20 AI-authored synthetic original article documents, two evidence-exclusion controls and 120 seeded queries, 20 answerable/20 related-only/20 no-evidence in each 60-query split. It can exercise calibration and recovery but is neither representative production evidence nor human grounding judgments. Policy activation, physical streaming and spoken accessibility gates remain open.

## 2026-12-04 contract commit and shared proof window

V2 TypeSpec/generated SDK committed at `e4471902`. Core reported new source/enrichment conflict and generation-offset DB tests; final-source verification remains pending. Web identified and reproduced a CORS header loss on real SSE; the corrected fixture returned the full start/sources/delta/done sequence with its origin header. App workers share a read-only proof window against API 5489/auth transport 5499; DB 5458 must not be truncated until both release it. Lead inspected the generated discriminated union and committed contract inventory; this is partial integration evidence, not final review approval.

## 2026-12-04 packaging and publication boundaries

Core owner holds API/worker Dockerfiles and the web/backend publication workflow changes. Generated client must build before shared after the V2 type dependency. Candidate Linux images and startup remain required. The web gate must fail closed without genuine same-SHA backend readiness provenance; a validator fixture is not an activation receipt. No deployment or migration against hosted data is authorized.

## 2026-12-04 physical-device availability

Paulo answered “No physical phones available.” Continue implementation and simulator/emulator checks. Physical iOS/Android incremental/proxy streaming and spoken accessibility remain unavailable proof, holding the corresponding native release/acceptance gate. This availability answer does not waive the approved acceptance criteria or grant merge/deployment.

## 2026-12-04 web visual cleanup and iOS tool gap

Lead inspected the actual desktop/light and touch/dark app screenshots and web report. Header-only entry is present. Removed the decorative page-title magnifier and redundant eyebrow; the idle helper now says “Find a phrase, title or link in your saves.” Scope and behavior are unchanged. Core will refresh final checks/render evidence for this small final-source change.

Native reported iOS header/Find/Preview/reader-open simulator proof, but the device Back command failed before dispatch with a HID error and failed the prescribed foreground retry. It stopped iOS interaction under tool rules. Exact failure receipts are requested; iOS reader-return/Ask runtime proof remains unavailable. Android proof continues.

## 2026-12-04 serial core checks and evaluation integration

Both app lanes released the fixture. Core stopped owned API/auth services and reset only DB 5458 before serial regression suites. Lead inspection of the evaluator identified held-out similarities entering Ask candidate selection and first-threshold-only human scoring. Core was directed to separate exploratory one-threshold smoke from real development-only, human-judged calibration and frozen held-out evaluation, with bounded/resumable provider work. Policy remains inactive. Native runtime receipts remain pending report delivery; no tool bypass authorized.

## 2026-12-04 authorized native retry

Paulo approved “Retry these T3 device routes” for the prepared version-8 ARM64 APK and an alternate iOS simulator, preserving installed data. Lead opened fresh owned T3 claims for Pixel 7 emulator and iPhone 17 Pro/iOS 26.5. Installation on the alternate iOS simulator passed. No app traffic or UI fixture was started while core retained DB ownership.

Android version-8 installation failed `INSTALL_FAILED_UPDATE_INCOMPATIBLE`: the installed app signature differs. The tool advised uninstalling; that conflicts with the data-preserving grant, so no uninstall or app-data deletion occurred. Read-only package/certificate diagnostics and a T3 device screenshot confirmed the older fixture app remains. New APK signer SHA256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`; installed signer `c3c784b67e1aad1db17bd7b1af764e73f36b3a63c4eef11e8bd87645a3e30580`. Android interaction remains held pending a compatible authorized route.

Core moved only the labelled disposable DB to its isolated VM after a shared-VM resource crash; fresh serial retest is pending. The initial exploratory answer run stopped after OpenRouter reported the copied Gemini model unavailable. A separate explicit evaluation using the declared Search policy model is planned; original env and failed receipts remain. No quality or activation pass follows from that smoke.

## 2026-12-04 regression-source grounding

The existing Today’s5 metrics tests read SQL markers from `apps/mobile/IMPLEMENTATION.md`, but the current guide routes that original SQL to `IMPLEMENTATION-history.md`. Lead found all G-1–G-6 blocks there and checked the cohort/DST/denominator semantics against the approved Save+Today’s5 §8.8. Core can redirect the read without changing query bytes or assertions. This fixes a baseline documentation-source drift; no old release authority is resumed. Linux API startup passed; worker builder libc compatibility and full-capacity harness repetition remain under core verification.

## 2026-12-04 installed Android client route

Paulo approved “Use the installed dev client” for the current Android native runtime with final Search JavaScript, preserving installed data and keeping new-binary evidence separate. Lead prepares isolated Metro 18087 for that client and the installed alternate iOS simulator. App traffic remains gated on core’s exclusive DB test window. A task-owned ignored development env and separate Metro temp cache supply isolated fixture URLs; original env files remain unchanged.

## 2026-12-05 interrupted continuation

User says “Continue” after root interruptions and the implementation owner’s connection failure. Root read the failed thread and cached state, rediscovered the approved Sol 6.1/Codex/high route once, and resumed the same owner because its uncommitted checkout and owned processes are costly state. No model/provider switch. Local API/auth/Metro ports were no longer listening. Restoring services and then continuing actual native proof is pending. Before interruption, alternate iOS current JS completed explicit Find/Ask and original citation Preview; remaining Back/stop/offline/filter/theme/scale and Android checks were not claimed.

## 2026-12-05 native runtime and filter refinement

Current JS ran on iOS17Pro and a task-only Android debug package after proving the installed release app was not debuggable. The external Gradle override kept committed native configuration and existing app/data unchanged. Both native Back paths restored query and loaded rows. Natural append typing preserved committed intent and disabled Ask. The replacement-fill automation invoked Clear; no product-state defect was claimed from that artifact.

Native filter UI exposes the entire vocabulary as full-width controls with Apply/Cancel below all options. Root requested compact progressive selectors, bounded vocabulary browsing and reachable actions within approved scope. Current native filter proof is paused for that refinement; all owner/draft/focus/token constraints remain. UI commit `026b7f2e` has web 563 and mobile452 tests plus existing skips and full typecheck green. Core cancellation remains unpassed under actual Bun1.3.11 post-body disconnect behavior; its bridge is being proven, not waived.

## 2026-12-05 retained legacy privacy check

Root inspection found retained legacy Search still uses streamText’s default error logger and logs raw repository error objects. The same provider-error mechanism had exposed prompts/source URLs in the exploratory run. Core was directed to suppress/sanitize those legacy paths while preserving wire behavior, with actual provider-error log coverage. V2-only suppression or HTTP URL sanitization does not close the legacy privacy requirement.


## 2026-12-05 — Native continuation and final integration

UI unit026b7f2e and compact-filter correction44932079 are committed. The Lead rebuilt only owned Metro after both apps initially loaded an older cached bundle. Latest-source native filter/draft/scoped-source/Stop checks passed. Dark accessibility-extra-large control checks and Android actual cached-metadata/offline/reconnect/history removal passed; original device settings were restored. DB5458 was released for serial final checks. Detailed proof and remaining native sign-out fixture limitation are in verification.md.

The owner reproduced the native sign-out fixture omission at the existing share-key revocation route; app authentication is not bypassed. Latest owner receipts report shared620, API 448, worker48 and workspace8-task types passing. Broad capacity initially failed at the accepted dataset size; query-plan fixes preserved literal/semantic scope and exact ranking. A diagnostic20-sample run now returns200, but required repeated workload, identity and larger-owner checks remain pending. Synthetic development Related recovery 14/20 still fails; human held-out grounding and physical/spoken evidence remain absent. Actual policy is inactive. Whole-feature Sol review remains 0/3, and no PR/merge/deploy occurred.


## 2026-12-05 — Frozen implementation and cleanup

Owner committed core 67262c0a, readiness c20593ff and harness 771322fc. Full shared 621/API 448/worker 49/monitoring SQL 15/harness 5 and client suites/types/generation/builds pass, with confirmed base skips/lint failure recorded separately. Independent no-comments report proposed 18 blocks / 41 comment lines and six proven external keeps; Lead applied the accepted comment-only cleanup at e8f32f1b, no architecture flags or behavior changes. Affected lint, full workspace8-task types and scripts types passed.

Controlled capacity standard/larger five-run workloads return100/100 HTTP 200 each, with zero identity violations. Broad requests all degrade at the exact semantic deadline; narrow requests complete. Timing/coverage/identity/provider receipts are retained under evidence/capacity-2026-12-05 and explained in verification.md. Genuine provider unavailable/abstention outcomes do not count as attributed-prose qualification. Physical, spoken and heldout human quality remain open; policy is inactive. No implementation-review round or PR has occurred yet. Origin/main remains base ef06f4d.


## 2026-12-05 — Independent review round1, corrections active

Fresh GPT-6.1 Sol/Codex/high reviewer returned CHANGES REQUESTED on bbccddd2: ten blockers and one should across S1–S11. The Lead confirmed the named source boundaries. The durable review-r1.md records exact triggers and proof; the implementation review ledger is1/3 spent, not reset by code ownership changes.

Lead regressions reproduced S8 natural blank deletion leaving Find/Ask active, S10 canonical online tag disappearing offline, and S11 production-prefixed HTTP outcomes bypassing the failure meter. They failed before code changes and passed afterward. Commit4539dfb2 adds native cancellation/late-completion/scope and case/NFC tag regressions (13 passing targeted tests);310789b2 adds real prefixed HTTP failure-window proof (one passing test). Scoped native/API types and changed-file lint pass. These are fixed pending independent recheck, not review approval.

S1/S2/S3/S4/S5/S6/S7/S9 remain assigned to a fresh correction owner with unchanged public scope and generated wire contract. No PR, merge, deploy, policy activation or fabricated qualification evidence follows from the prior passing suites.


## 2026-12-05 — Review corrections frozen, second review next

Correction owner completed S1/S2/S3/S4/S5/S6/S7/S9 through1f7cb19c, preserving Lead S8/S10/S11. See corrections-r1.md for first failures, minimal structures, commits, tests and hashes. Full shared627/API449/worker49/web586+1skip/native478+2skip, generated contract, eight-task types, SQL guards and web production build pass. No physical, human or real-prose acceptance is inferred.

Lead found a remaining S4 edge: failed judge-only re-evaluation left a prior frozen selection file intact. The extended real CLI regression failed, then passed after a58e0f90 invalidated that derived selection on failed current controls. Eight pure harness tests and scripts types pass; no DB/model calls. Real Next header reentry after a completed answer returned global idle with a changed route ID. Both current-JS native apps completed a valid cited stream and natural blank deletion removed active/received work. Owned browser/web/Metro were stopped; fixture and owned DBs remain for final review. All eleven findings remain fixed-pending-independent-recheck, ledger1/3 spent. No PR/merge/deploy/activation.
