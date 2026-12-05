# Search correction owner handover — 2026-12-05

> Context: **historical** — Executed Search review corrections through 1f7cb19c; independent recheck remains required.

Goal: finish eight assigned independent-review corrections S1/S2/S3/S4/S5/S6/S7/S9 for approved r13 global header-only Studio Search. Outcome: all eight code corrections are implemented, verified and committed. This is execution evidence, not independent approval, activation or delivery.

## Frozen candidate and ownership

- Branch `feat/search-redesign`, final code candidate `1f7cb19cf446463edf46f473cc66073323f73c9d`, original base `ef06f4dcbb5eb13182a1ed27728add881434f888`; correction start `310789b212657efaa2b2a911c4e707a641d772b7`.
- Lead retains docs/context/evidence, independent Sol round2 and PR ownership. Review ledger stays round1/3 used. No extra review round, PR, push, watch, merge, deployment, ticket, external provider/model call or permission question occurred.
- Starting dirty state: Lead's docs/context-map.json, coverage.md, implementation-history.md and implementation.md; untracked review-r1.md and unrelated .Jules/sentinel.md. All were preserved. Lead subsequently added its own evidence/review-r1-corrections directory; no correction worker edited or staged it. Final dirty state consists solely of those Lead-owned docs/evidence and sentinel. Code and staging are clean.
- Original checkout, environment files and hooks were preserved. Next production build rewrote apps/web/next-env.d.ts's local route-types reference; that incidental task-created change was restored to its original byte content and excluded.
- Two authorized disjoint workers used GPT-6.1 Sol / Codex / high, resolved once from this thread's catalog. Web owned apps/web; native owned apps/mobile. Neither spawned nested workers. I owned shared/API/worker/migration/scripts, generated inputs, DB and integration. Their reports are web-correction-report.md and native-correction-report.md in this directory.
- Public SearchIntentV2/SearchScopeV2/SearchAskEventV2 wire shapes are unchanged. Full `bun run apispec` passed; no TypeSpec, generated SDK or lockfile diff exists from the correction start. No SDK hand edits.

## Organizing structures and correction proof

| Finding | First meaningful failure | Fix and passing receipt | Commit |
| --- | --- | --- | --- |
| S1 | web-S1-before.log: 1 failed/16 passed. Actual SearchSession fresh header entry after populated answer retained the previous intent; Apply with blank input could use it. | Complete fresh-route state replacement makes optional intent/page/answer/errors absent. Recorded-route Back uses its separate restoration branch. web-S1-after.log:17/17 includes blank Apply and answer/row Back restoration without Find/Ask restart. | 35727f99336d1b23c97c7e045d63e3dbe3e661aa |
| S2 web/native | web-S2-before.log:10 failed/33 passed; native-s2-red.log:8 failed/14 passed. Actual decoders accepted contradictory/missing/unused/duplicate accounting, cited abstention, empty or marker/punctuation-only answered, and error omission. | Each decoder owns a Set of accepted emitted citation numbers and meaningful Unicode letter/number cited prose. Done/error must reconcile exact duplicate-free sets; answered requires cited prose, abstained none; pre-source error permits empty accounting. Corruption remains STREAM_INVALID and received attributed text/sources stay incomplete. web-S2-after.log:43/43; native-s2-green.log:31/31. | web5c64d4690681405631835d5ad38db7925a5a64c0; native4659d808a93f6e31dd671b71be5e3ed6075f0b39 |
| S3 | native-s3-red.log:3 failed/5 passed. Namespace read failure escaped quarantine; removal did not synchronously hide all recents; older acknowledgement could lift newer deletion quarantine. | Existing owner lane advances deletion generation and quarantines synchronously before read/write. Protected read/write persists existing pending-purge marker when possible. Only current-generation success lifts quarantine; controller hides recents immediately and owner-bound Retry remains serialized. native-s3-green.log:23/23. | 4f80ffb5997511354d11b256c84b921878e9f4a8 |
| S4 | s4-before.log:2 failed/2 passed. At lowest precision-passing threshold-1, synthetic development precision1/recovery14 failed while heldout recovery20 passed. Actual qualify reached the later unrelated missing-evidence gate instead of rejecting development, and actual judge-only CLI wrote a frozen selection. | Preserve precision-only threshold selection; qualification recomputes development Related semanticMetrics.pass before receipt, then existing heldout/Ask/human controls. Judge-only records relatedDevelopment and freezes only when that control passes. s4-after.log:7/7 across calibration, qualification and readiness,34 assertions. Test signatures/ratings are explicitly synthetic unit inputs, never actual acceptance evidence. | 77f4f61c0c74328885ba851b688328d37ca0b13d |
| S5 | s5-before.log:real stored-source Search regression expected extracted_article but got non_article. s5-private-before.log:real private Lightpanda processor left active_chunk_generation null. | Actual validated extraction.provider lightpanda added to SQL origin rule and private-original predicate; provenance is retained unchanged. YouTube/X/partial non-article exclusions remain. Real stored sources, whole-generation publication, Search labels and Ask source admission pass, including private original processing and retained reader-private behavior. s5s6-coupled-final.log:174/174. | 1f7cb19cf446463edf46f473cc66073323f73c9d |
| S6 | s6-before.log:4/4 real-DB failures. Transfer during held fetch threw BookmarkNotFound rather than source conflict; source/URL replacement accepted stale fetched work; owner private-description metadata was overwritten. | SearchWriterFence has readonly expected owner, source URL, source version, enrichment revision and title provenance. Capture checks expected owner/URL before projection mutation. Process keeps expected owner and original URL across every recapture, checks candidate before assignment, and settles conflict with the original fence. Initial processing write also uses the fence. ensureScrapedContent captures before fetch; storeFetchedContent locks bookmark/source and checks owner/URL/source UUID before any insert/body/metadata write, preserves current owner title/private description/notes and atomically rebuilds current projection. finalize checks URL as well as owner/source. s6-after.log:4/4 real row/source equality checks; s6-coupled-final.log:154/154; final combined174/174. | ae863aad4f6990a4477f11bf86f8c5c9dbabd30b |
| S7 | web-S7-before.log:6 failed/22 passed. Find/reentry/refocus never updated capabilities, expiry absent, failure retained ready cache, successful unavailable response lacked explicit recovery. | Owner-memory cache has checkedAt,60s expiry, current capability phase/error, expiry/reentry/refocus/Find revalidation and explicit Retry availability. Recorded routes use current owner capabilities. Expired Ask awaits readiness under owner/epoch/attempt/intent fences; no automatic paid Ask. web-S7-after.log:29/29. | a4e8b768bcb53c9ccf0e7f6f23a7498ee27a87cc |
| S9 | native-s9-red.log:3 failed/15 passed. Actual screen retained rejected quote after Close; known CHANGED/EXPIRED token dispatched again. | Owner-controller active-intent rejected-token Set suppresses row quotes and source passages and blocks dispatch until fresh cursor-free Find. Recognition/Open and old numbered source bindings remain; Refresh closes old preview/answer, retains unsent draft/scope and uses fresh page revision/anchor/token. native-s9-green.log:23/23 includes actual row/Sheet/source controls, transient valid-token retry and late old-intent rejection. | 54dd8539ad64bf96c491aca269e240aed33c7ba0 |

Lead's S8 natural blank draft cancellation, S10 NFC/lowercase offline tag matching/vocabulary and S11 production-prefix real HTTP failure meter remain integrated. Full client/API suites include their existing regressions. No duplicate fixes were made.

## Exact setup and reproducible commands

All Bun commands use `PATH=/tmp/search-implementation-2026-12-04/bun-1.3.11:$PATH` (Bun1.3.11). All backend suites were serial, with this explicit environment:

```sh
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5461/postgres
NODE_ENV=test
TEST_DB_ALLOW_NONLOCAL=1
TEST_DB_ALLOWED_PORT=5461
COMPOSE_PROJECT_NAME=cosmic-search-redesign-0601978d
```

API/worker also used `SUPABASE_URL=http://127.0.0.1:5497 SUPABASE_SERVICE_ROLE_KEY=local-correction-tests`; actual auth/model transport tests construct their own ephemeral local listeners. No retained UI auth session was used or changed.

| Command / stage | Receipt and result |
| --- | --- |
| `bun run --cwd packages/shared test -- --runInBand --testPathPatterns=search-writer-fetch` before/after | s6-before.log4fail; s6-after.log4pass, actual held fetch/current row/source state |
| `bun run --cwd packages/shared test -- --runInBand --testPathPatterns=search-v2 --testNamePattern=Lightpanda` before | s5-before.log1fail |
| `bun run --cwd packages/shared test -- --runInBand --testPathPatterns=search-lightpanda` before | s5-private-before.log1fail |
| `bun test --cwd scripts search-release/qualification.test.ts` before | s4-before.log2fail; real CLI judge-only and signed synthetic qualify invocation |
| `bun test --cwd scripts evaluation.test.ts search-release/qualification.test.ts search-release/readiness.test.ts` after | s4-after.log7pass/34 assertions |
| `bun run --cwd packages/shared test -- --runInBand '--testPathPatterns=search-writer-fetch|bookmark.service|bookmark.processor.service|bookmark-content-refactor'` | s6-coupled-final.log154pass |
| `bun run --cwd packages/shared test -- --runInBand '--testPathPatterns=search-v2|search-lightpanda|search-writer-fetch|bookmark.service|bookmark.processor.service|bookmark-content-refactor'` | s5s6-coupled-final.log174pass/6suites |
| `bun run --cwd packages/shared test -- --runInBand` | correction-shared-full.log627pass/43suites |
| `bun run --cwd apps/api test` | correction-api-full.log449pass/38files/4051assertions; real walking/auth/PG/model/production-prefix transport included |
| `bun run --cwd apps/worker test` | correction-worker-full.log49pass/5files/142assertions; actual pgmq repair included |
| `bun run apispec` | correction-apispec.log exit0, full compile/generate/CJS+ESM client build; no public source/wire diff |
| `bun run typecheck` | correction-typecheck.log8successful tasks, exit0 |
| `bun x tsc --noEmit -p scripts/tsconfig.json` | s4-types.log and correction-scripts-types.log exit0 |
| `bun run --cwd apps/web test` | web-correction-tests-final.log586pass+1existing skip/29files |
| `bun run --cwd apps/web typecheck` / `lint` | web-correction-typecheck.log and web-correction-lint.log exit0;0errors/105existing warnings; token/a11y/generated checks included |
| `bun run --cwd apps/web build` | correction-web-build.log exit0, production Next build |
| `bun run --cwd apps/mobile test -- --runInBand` | native-corrections-full-tests.log478pass+2existing skips; final focused native-corrections-focused-final.log53pass after test-only tuple typing adjustment |
| `bun run --cwd apps/mobile typecheck` / `lint` | native-corrections-types.log and native-corrections-lint.log exit0;0errors/17existing warnings; final owned lint and generated tokens pass |
| `bun run --cwd apps/api lint` | correction-api-lint.log1unchanged base error: unused url in save-summary-quality.test.ts:253;83existing warnings. Verified same base source at ef06f4d; no new errors. |
| From apps/worker `bun x --no-install eslint 'src/**/*.ts'` | correction-worker-lint.log exit0, read-only lint |
| `MONITOR_IT_ADMIN_URL=postgres://supabase_admin:postgres@127.0.0.1:5461/postgres MONITOR_IT_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5461/postgres MONITOR_IT_OWNED_TARGET=127.0.0.1:5461 bun test --cwd scripts monitoring/__tests__/save-bookmarks.sql.test.ts` with explicit backend env above | correction-monitor-sql.log15pass/53assertions, actual migrated disposable SQL |
| `git diff --check`; code/staging status; generated source diff from310789b2 | pass; no dirty code/staging; no TypeSpec/client/lockfile diff |

All focused client exact commands, initial failures, corrected cases and hashes appear in the two worker reports. First wrong-cwd scoped ESLint attempts were corrected without source/assertion/timeout changes. Native's first tsc failure in the new Jest tuple callback was fixed with named object cases, with no cast/suppression.

Inherited test integration preserved behavioral assertions. Service mocks were migrated to the atomic storeFetchedContent repository boundary, disposal expectations now include the separate fenced processing transaction, and the URL-change assertion was strengthened from metadata_conflict to source_conflict plus exact unchanged current-row equality. No limits, timeouts or failure assertions were relaxed.

## Task-owned resources

Inventory used only Docker context `colima-search-redesign-proof-0601978d`. Verified labels `cosmic-dolphin.task=search-redesign-0601978d` and existing __test_database_marker on5461 before mutation. Stopped only task-owned startup containers cosmic-search-api-startup-0601978d5488 and cosmic-search-worker-startup-0601978d5487, which used5461. Both remain stopped for Lead final-image work. Default/shared resources were untouched.

Updated SQL was applied only by existing guarded `bun run db:test:reset` with TEST_DB_ADMIN_URL=postgres://supabase_admin:postgres@127.0.0.1:5461/postgres and explicit disposable env (correction-reset5461.log,37migrations,exit0). DB5461 was exclusively owned for serial truncating suites; the DB/volume remains healthy and retained. DB5458/API5489/auth5499 and their sessions/corpus, DB5460 capacity corpus, devices and original checkout were untouched. No fixture restart, reseed, image build or infrastructure reset occurred beyond that authorized disposable5461 reset.

## Architecture choice and independent inspection

Feature/Arena separation stayed inside the assigned no-extra-panel scope. I compared mutable recapture plus post-fetch guards with immutable expected-owner/URL capture plus a transaction at the fetched-content repository write. The latter owns admission before mutation, keeps current row fields authoritative and avoids a second queue/index. For qualification I kept the precision selector separate from the development positive-control gate; folding recovery into selection would choose a different policy rule. Client worker alternatives and independent final-diff inspection are in their reports.

After implementation I inspected the actual shared/client diffs against the original findings independently of the implementation rationale: expected owner/URL checks precede recapture mutation, candidate fence is checked before assignment, original A fence survives conflict, fetched content writes are atomically guarded, legitimate same-source owner edits/reader behavior remain, streams reconcile before admission, rejection does not substitute old citations, and unavailable recovery never starts paid Ask. Deslop removed the now-unused local X_SITE_NAME constant and retired the old split fetched body/metadata write path; no new logging, casts, suppressions or timeouts were added to product code.

Throughput checkpoint: contract boundary unchanged and source/spec inspection before fan-out; web/native disjoint, core single owner; generator and DB mutations single owner with backend suites serial; each owned unit reproduced a meaningful failure and passed its scoped suite before commit. Principles read/applied: Foundational Thinking, Model the Domain, Prove It Works, Sequence Work into Verifiable Units and Architect; existing Feature/Arena separation was retained without another review round.

## Remaining proof and next action

Owner: Lead. Next: fresh independent GPT-6.1 Sol round2 against this candidate, incorporate existing docs/evidence dirty state and assemble the feature PR. Code/index are frozen; no further correction-owned test or DB work remains.

Final-image stamping/build/startup remains Lead's next stage; old bbccddd2/771322 receipts are historical after this source change. No image identity was relabelled. Genuine development/heldout policy qualification, human semantic grounding/recall observations, actual attributed-prose timing, physical iOS/Android through the actual proxy, final platform render/reader-return and spoken assistive-technology evidence remain unproved by these deterministic tests. Existing synthetic fixture and simulator/emulator receipts retain their own scope. Policy is still inactive; independently frozen synthetic corpus SHA9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37 unchanged. No human ratings were invented and no paid loop was run.

## Correction source and test SHA256

All paths are relative to the implementation checkout. Hashes are from the frozen actual HEAD source, including client tests and generated-shape consumers.

| Path | SHA256 |
| --- | --- |
| `apps/mobile/components/search/SearchSheets.tsx` | `524906f13e58c8db5a9ec459e559e29f36a86ecb86a313207f6b50e2b3aa078a` |
| `apps/mobile/components/search/SearchUI.tsx` | `9f609432b937558721f9eeee30bfd28d93f14f45fafd2d2eaf475e06749405a2` |
| `apps/mobile/contexts/__tests__/SearchContext.test.tsx` | `84d879e76dc04917e221f97b8114cd59e50c23f50679df5d910dee2539be9a8b` |
| `apps/mobile/lib/__tests__/search-controller.test.ts` | `8f723069ed1598876f2fc2769587b99ca48fdb2cd5a6c2a1a2463e3719014c35` |
| `apps/mobile/lib/__tests__/search-history.test.ts` | `1ac7e41c967a753a133f35219f315ed2ba40950b7054c6ed2dd9a0601afd6d93` |
| `apps/mobile/lib/__tests__/search-v2.test.ts` | `964560a9ad43556a8f78fb41c3b1e0803b55292afd6a9bcd2cdf443a41e68869` |
| `apps/mobile/lib/search-controller.ts` | `3b4b90f1e6d7d9aef8a2f4bd9dc4a1f79c9b8e5733b471e3cc46e7a250e1ac56` |
| `apps/mobile/lib/search-history.ts` | `76d56c982980e7936049958565a13c5efa6881cbc549cda1f027b890b5a3fa21` |
| `apps/mobile/lib/search-v2.ts` | `bf5c115b724ac6ae9c5beeadd7f6e5045c2be6f56f07aa7e6a13811d7b84ac84` |
| `apps/web/components/search/__tests__/search-view.dom.test.tsx` | `9a781e236acb25d89d0712e80fc90b68cae03b893f16964ab0c01cf4f06495aa` |
| `apps/web/components/search/search-view.tsx` | `f8065bad3d53ffa18f5a1a55509332040529a1143e4a95ced1a419a82c141499` |
| `apps/web/lib/search/__tests__/search-state.test.ts` | `ad41100ebea996b4fd806259a0e17615fd7a329f4abb79483dffb0406d0756c6` |
| `apps/web/lib/search/__tests__/stream.test.ts` | `58dbbfe27f30317af1e696be4218e655b60f2d32e0b8a180104105ba072fdc30` |
| `apps/web/lib/search/session.ts` | `9570200e4b4572bc978d07a467190a8c659ebbc270197f7e826135c84be81db4` |
| `apps/web/lib/search/stream.ts` | `660583340dc0704a0ac12a1e64496dbe7d7d958f9c7d62c33332f49cd5b633b8` |
| `packages/shared/src/__tests__/integration/search-lightpanda.test.ts` | `6916ad02b8dd48473c0db6348ab0d3b8cf0505201a03867a94144fe550d3c5e5` |
| `packages/shared/src/__tests__/integration/search-writer-fetch.test.ts` | `becd93901742c71d50a31f6a3c07098d998a19bc60a2a19158fa3c40ebc1ff58` |
| `packages/shared/src/__tests__/services/bookmark.processor.service.test.ts` | `46fdb9c21919654e4681a8767aada6874854485634e0e77db4ee7b383d422443` |
| `packages/shared/src/__tests__/services/bookmark.service.test.ts` | `506651410e0dcaf13448fe2fa1cf79a6d683b37e0020ba7b9a3208121997b15a` |
| `packages/shared/src/__tests__/services/search-v2.test.ts` | `7f422b38c82c62d44f214d83f45b81731a5297ed1979337b9a05ee7974500a61` |
| `packages/shared/src/repositories/bookmark.repository.ts` | `a78fb1a86d645a9242db4fc547f8a936daafc758874bf89079fb977eca2d549b` |
| `packages/shared/src/repositories/search-projection.ts` | `ea4857076976e54143c593839a08b916dfe42b7bd511392f7e0debe57b658ca8` |
| `packages/shared/src/services/bookmark.processor.service.ts` | `49bdad32536d6b070c8b9b813037dbb1f76bb2fa4ab71f670cfecb2aead8972f` |
| `packages/shared/src/services/bookmark.service.ts` | `c42b189db0a336e571e90cea95f613e04c20db491a323c1dfe2a7e4925efc4ca` |
| `scripts/evaluate-search.ts` | `5fccf9a5d7cfbff9739cffb38023207226f7c522b5fdb3241780f95fc1f723e9` |
| `scripts/search-release/qualification.test.ts` | `272f7552356cca029d3a7283107401bd55c547a2aa95f965865c3c390cde49c5` |
| `scripts/search-release/qualify.ts` | `d3f788564096e3ee6aae6382a22e1d15f76e920f1613dd6b73a3d11ddcb20dac` |
| `supabase/migrations/20261204000000_search_v2.sql` | `80019285809f4c8870e267ca9ae2ba6aad38d8b30001f346b808da97e3e02403` |
