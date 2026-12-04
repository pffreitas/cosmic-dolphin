Current delivery: [feature PR #273](https://github.com/pffreitas/cosmic-dolphin/pull/273) merged into main at `c7fd5abe37d22f6817bde2279b35fb6b15bf5af6` after both PR checks passed on `2cca2de4`. [Round 4 APPROVE](round4-review.md) covers the unchanged application inputs, including the supplemental Save correction on `ceaf2bbb`. All four rounds are used. Deployment and native distribution remain separate and unverified. Existing proof and limits below retain their stated boundaries. Earlier delivery restrictions below are historical.

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

Current full-send state: [Linux release-input proof](release/README.md) passes. Feature publication and merge succeeded on 2026-12-01. The final documentation receipt completes housekeeping when integrated into main. [Tasks](../tasks.md) records the triggered workflows, one post-merge Maven HTTP 429 retry, cleanup and follow-ups.

# For you availability implementation evidence

Local proof: [Mac evidence and limits](mac/README.md) records 13 simulator cases and 12 actual Next browser journeys. The current full-send grant authorizes merge after the required gates. Manual rollout and TestFlight remain outside scope.

Implementation owner handoff, 2026-11-30. Whole-feature review completed APPROVE after three rounds; native device acceptance and release proof remain open. No PR, merge, deployment or TestFlight action occurred.

Original base `738681fde4e81154d0508f794629b50e2234b024`. Effective implementation base `9c0b90f27b7fbe73d748bd756dff34ced518443e` after the parent requested rebase. Starting state contained only untracked approved feature artifacts. Environment files and hooks were preserved.

## Candidate

- `6d82167de1064f9ccaff2fdcb67f8023c0feed6b` extends the existing repository/ranking session and adds HTTP/client proof and a rerunnable SQL proof script.
- `968168d` updates current web/native Home, without replacing main's headline/brief composition or owner fences.
- `369b897f7e3826097f4293e060d3871fdd584755` strengthens SQL safety and renderer acknowledgement tests. Its Vitest change inlines Floating UI so its ESM imports use web's React 18, matching the existing Radix test configuration. Opening the real feedback menu first exposed a second hoisted React instance.

The existing finite RankedSession remains the ordering/cursor owner. Repository partitions own unread supply before caps. Public retrieval uses exact persisted URL identity, complete feedback/block/library guards, deterministic representatives and readiness constraints. No contract/schema/client-generated source changed.

## Verification

| Evidence | What it proves |
|---|---|
| [backend-gate2.log](backend-gate2.log) | Runbook serial backend gate passed. Shared 580 tests across 39 suites; worker 48; API 427. Explicit local DATABASE_URL, NODE_ENV=test, COMPOSE_PROJECT_NAME=cosmic-dolphin, Turbo loose environment, concurrency 1 and force. |
| [contract2.log](contract2.log), [client-build.log](client-build.log), [shared-build4.log](shared-build4.log), [api-build4.log](api-build4.log), [worker-build.log](worker-build.log) | Fresh contract compilation and explicit workspace builds passed. No TypeSpec changes. |
| [api-feed-final.log](api-feed-final.log) | 60 API/service tests passed after final backend build. Includes actual Fastify HTTP, disposable SQL, real ranker and generated client recovering a 200-day-old save, opening owner detail, acknowledging the existing mark-read route and checking persisted read_at. Fictional auth is injected only at route registration. This is common generated-client HTTP proof, not a web/native UI journey. |
| [db-final.log](db-final.log) | 10 SQL/service tests passed. Covers old/12-served own recovery; limit-one reservation; 601 dismissed own prefix; 601 unsafe followed prefix; exact public representatives; read/archived/future-Later viewer identity suppression; private/block live changes; non-own dismissed URL suppression; deletion; deliberately saved own copy; primary-before-resurfaced; pending/public activation; public head replacement by new own supply; stable issued tail and terminal expiry; Unread chronology. |
| [web-final2.log](web-final2.log) | 138 affected web tests passed. Public-slug navigation, missing-slug exclusion, explicit feed rejection, Home owner/read/failure behavior. |
| [web-ack2.log](web-ack2.log) | 57 real Home DOM tests passed after Floating UI test configuration fix. Added test opens actual feedback menu, holds generated-client fetch acknowledgement, checks no early exhaustion, requests one no-cursor head, and renders actionable caught-up after successful empty. Fetch is a controlled transport, not a listening backend. |
| [native-final3.log](native-final3.log) | 47 native renderer/controller tests passed across Home edition, Home owner and BookmarkActions suites. Includes held last-card write, exactly one refill independent of tail, failed-write restoration, Undo without duplicates, public content for zero-library account, and held refill across A→B using real Auth/Capture providers, router, action controller and MobileAPI/generated-client fetch boundary. Fetch responses are controlled, not a listening backend. |
| [native-bootstrap-repro.log](native-bootstrap-repro.log) | Unmodified cold-root capture suite passed 30 tests on isolated rerun. No timeout or behavioral assertion was weakened. |
| [web-final-type2.log](web-final-type2.log), [native-final-type.log](native-final-type.log) | Web and native TypeScript checks passed. |
| [web-lint.log](web-lint.log), [native-final-lint.log](native-final-lint.log) | Lints passed with zero errors and existing warnings. Web accessibility/token checks and native token checks passed. |
| [sql-plans2.json](sql-plans2.json) | Actual EXPLAIN ANALYZE/BUFFERS for capped repository queries plus five cold/warm observations on the same seeded fixture. Run `bun scripts/prove-for-you-availability.ts`. The script creates and removes only its own fictional users/data. |

The plan fixture uses 601 dismissed own rows plus one eligible own and two duplicate public copies. SQL scans are not claimed bounded. Cold/warm observations include live checks and impression writes; database buffers were already warmed by seeding/EXPLAIN. Impression state resets between runs. Shared-host load is uncontrolled; there is no production baseline, latency target, speedup, limiter profile or performance comparison claim. Public duplicate-heavy scaling beyond two copies remains unproved.

The successful complete backend gate preceded a whitespace-only slug guard hardening and additional tests; the final shared build and targeted API suite passed afterwards. New SQL tests passed separately. Final UI tests/typechecks/lints ran after production client changes. No concurrent disposable database suites or fixture proofs were used for the successful gate.

## Failed attempts retained

- [backend-gate1.log](backend-gate1.log) preserves the first full backend failure. The command omitted COMPOSE_PROJECT_NAME, causing fixture environment assertions; a new HTTP test initially named a nonexistent generated method; native fixture-shutdown and content-budget timing checks also failed while competing client checks ran. The corrected complete environment with no competing test load passed in gate2. No timeout was increased.
- [native-tests.log](native-tests.log) preserves the first broad native run. Bun's script invocation ran the full suite rather than the intended pattern. It had 409 passing tests, a superseded empty-copy assertion and a cold-root auth-bootstrap timeout. The copy assertion was updated; the unchanged bootstrap test passed in isolation. This does not establish why the initial timing differed.
- [web-tests.log](web-tests.log) preserves the old fabricated-empty adapter expectation failure. The test now requires rejection.
- [web-ack.log](web-ack.log) preserves the duplicate-React Floating UI error while exercising the actual menu. [web-ack2.log](web-ack2.log) is the corrected pass.
- [native-final.log](native-final.log) and [native-final2.log](native-final2.log) preserve the new account-refill fixture failure. The test constructed an absolute URL from MobileAPI's relative test URL and threw inside fetch. Adding the fixture base fixed the test, with no production change; final3 passed.
- Intermediate DB logs retain fixture errors for unsupported replaceAll lib, handle length, slug length and same-owner URL uniqueness. The corrected fixture uses valid handles/slugs and distinct public authors. The original behavioral assertions remain.

## Historical questions recorded before whole-feature review

1. Existing `feed_feedback.bookmark_id` has `ON DELETE CASCADE`. Deleting a dismissed target removes its feedback record. The approved text says exact-ID protection survives deletion. URL suppression correctly ends on deletion and normal creates generate new IDs, but literal tombstone persistence is not implemented. No migration was added under the approved no-migration scope. Review must settle this discrepancy.
2. Device discovery returned `Agent device access is turned off for this environment`. No native simulator, physical device, signed binary, spoken accessibility or installed-client journey was proved.
3. No browser-rendered current Home screenshots, focus continuity, overflow or contrast measurement were produced. DOM/accessibility/token tests do not replace rendered acceptance. The approved prototype's proof is separate.
4. No combined real web renderer→running backend or native renderer→running backend recovered-open/read journey was produced. The generated-client HTTP proof and renderer-controlled transport proofs are separate layers.
5. No actual Linux API/worker images were built. Docker's default context hosts fourteen shared containers, including production-like Supabase services and the disposable test DB, on an 8 GB, two-core host. There is no isolated build VM/context here. No shared container was stopped, resized or reset. Linux image proof remains required before release.
6. Cold/warm SQL and common safety cases are tested, but exhaustive matrix coverage should be checked against coverage.md during review. In particular, public duplicate-heavy query-plan scale, global-like invariance with public ranking, followed-supply arrival on a warm public head, and all held-refill/newer-action permutations are not separately demonstrated here.
7. The complete original native run was not repeated after the final changes; affected suites and isolated bootstrap were rerun. The full backend gate was not repeated after test-only additions; corresponding SQL tests passed.

No user-facing outcome, production latency improvement, deployment, or binary availability is inferred from these fixtures. Parent owns task/coverage reconciliation and the whole-feature review.

## Round 1 client corrections

[Client fixes and rerunnable renderer/HTTP proof](round1-client-fixes.md) records the S1/S2/S3/FR8 corrections, test-first failures, full native run and S4 renderer-to-listening-backend journeys. It supersedes questions 4 and 7 above for those specific proof layers; browser/native binary/device and image-build boundaries remain open.

## Fresh-session reconciliation

Whole-feature Sol review completed APPROVE in round 3 on `226c066`; see tasks.md for the persistent ledger. Historical questions above do not imply that review is still pending. The base feedback cascade was assessed without a demonstrated normal-flow ID-reuse failure; schema remains unchanged. Renderer/HTTP proof supersedes questions 4 and 7 as documented in round1-client-fixes.md. Device access is now enabled, but no Android emulator/device is registered, and iOS is unavailable on this Linux host. Linux images remain a before-release gate, separate from PR readiness.

[Fresh-session browser/device evidence](fresh-session-validation.md): 36 actual web fixture layout cases and eight states passed; saved screenshots inspected. Native access is ready but device list is empty. Feature-specific browser/device journeys remain explicit gaps.
