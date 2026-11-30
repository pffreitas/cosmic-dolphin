# For you availability implementation

## Current outcome and next gate

- Outcome: implementation review APPROVED after 3 Sol high rounds on `226c0662537f5e3f910d44f182f3b8062ea29739`. All S1–S5 resolved. Required rendered/image proof remains incomplete, so no complete feature acceptance or ready PR is claimed.
- Owner: primary Feature session owns reviewed code and evidence. All implementation/review delegates have finished. Continuation requires the documented proof environment; no server/device claim is left running by this task.
- Next gate: close remaining coverage/proof rows, using device-enabled environment and isolated Linux image build context; then open one ready PR targeting main. No new implementation review round is authorized by this record.
- Blocker: remaining proof is incomplete. Native device access is disabled; browser/device rendered acceptance and isolated Docker image proof remain open. No known unresolved reviewed implementation finding.
- Authorization: implement and prepare PR. No merge, production deployment or TestFlight authorization.
- Release state: not merged; backend/web not deployed by this task; no native binary built/submitted/distributed by this task.

## Source and approval

- Branch: `for-you-feed-fallback`.
- Original HEAD: `738681fde4e81154d0508f794629b50e2234b024`.
- Starting state: only `?? docs/specs/for-you-feed/`; preserve approved artifacts, environment and hooks.
- Current remote fetched 2026-11-30: `origin/main` at `9c0b90f27b7fbe73d748bd756dff34ced518443e`.
- Effective implementation base: rebased onto `9c0b90f27b7fbe73d748bd756dff34ced518443e` before implementation. Its #270 Home changes and account-state fixes must be preserved.
- [Approved spec](2026-11-28-for-you-feed.md), Paulo 2026-11-29, SHA256 `7c922a8d4c18028e6ee3e2af956d9e8f04828b13b129010deef86ad3d21f06ef`.
- [Prototype](prototype.html), SHA256 `dbf65e99c46bd8130c1245de02f254312c92df2478128aa148d924e6f3d31488`.
- [Approval page](approval.html), SHA256 `5ad6e0d25dd6814fbc5fbb44f8025fe92ff02b711fa9346f5c5c7d063a953cec`.
- Prototype is synthetic web simulation, not API or native proof.

## Architecture and throughput checkpoint

Existing `RankedSession` owns finite edition ordering and cursor positions. The repository returns disjoint `{primary: BookmarkRow[], resurfaced: BookmarkRow[]}` own partitions and safe `FollowedSaveRow[]` public candidates. Persisted `source_url` is the identity. Public fallback activates only after personal readable exhaustion. Clients retain the existing action controller and refresh after acknowledgement.

Extending the existing session was chosen over a separate fallback coordinator because it keeps one owner for order, deduplication and cursor lifetime. This follows the approved architecture. Model the Domain shaped the typed partition boundary; Prove It Works and Test Behavior, Not Implementation require observable transport, acknowledgement and ownership evidence.

1. Blocking first steps: read approved contract/artifacts, verify source and remote, integrate current main before edits.
2. Independent workstreams: one coupled implementation owner; primary writes task/coverage records and reviews.
3. Shared mutable state: code/git operations belong to implementation owner during implementation; disposable database suites and fixtures run serially. Primary does not reset DB or edit implementation concurrently.
4. Smallest safe decomposition: one owner maintains repository, session and acknowledged client action invariants across layers. No nested delegates.

## Verification and review

See [coverage matrix](coverage.md). All evidence is pending until linked to actual checks at the candidate head. Preserve failures and distinguish unit, integration, HTTP, render and binary proof.

- Fresh contract compilation and unchanged serialized wire contract.
- Runbook serial disposable-DB shared/API/worker gate.
- Affected web/native tests, lint/typechecks, token/accessibility checks.
- Actual API/client recovered-content opening and mark-read acknowledgement on both clients.
- Cold/warm timing and query-plan evidence on identical fixtures; no production performance claim.
- Linux API/worker image proofs before release, without disturbing shared resources.

Whole-feature Sol review ledger: 3 of 3 default rounds used; APPROVE, no open findings. No review budget remains under the default cap. One ledger persists through subsequent fixes. Extension to at most 5 only under sol-loop's stated security/state conditions. Usage not reported.

| Round | Base / reviewed head | Model | Verdict |
| --- | --- | --- | --- |
| 1 | `9c0b90f` / `a9897d1` | GPT-6.1 Sol high, Codex | CHANGES REQUESTED |
| 2 | `9c0b90f` / `e5af1ff` | GPT-6.1 Sol high, Codex | CHANGES REQUESTED; S1–S4 resolved, S5 new |
| 3 | `9c0b90f` / `226c066` | GPT-6.1 Sol high, Codex | APPROVE; S5 resolved; no new findings |

| ID | Severity / criterion | Finding | Outcome |
| --- | --- | --- | --- |
| S1 | blocker; FR-1/10/12 | Native drops earlier independent action acknowledgement when it completes last; refill can run before all removals settle | Resolved by round 2 |
| S2 | blocker; FR-10/12 | Web global action version suppresses independent failed-row rollback and permits pending-row resurrection | Resolved by round 2 |
| S3 | should; regression/FR-10 | Affected native component test still expects old immediate empty state; reviewer full run 414 pass / 1 fail / 1 skip | Resolved by round 2 |
| S4 | should; G-3/NFR-1 | Both actual client renderer journeys to running ranker/backend missing | Resolved by round 2; [boundaries](evidence/round1-client-fixes.md) remain explicit |
| S5 | should; FR-9/10 | Replacement props invalidate held refill payload and also prevent recovery loading cleanup | Reproduced in round2-s5-red.log; separate owner/action cleanup from input-version payload guard. round2-s5-green.log: 62 pass/1 opt-in skip; typecheck/scoped lint pass. Resolved by round 3 |

Review also identified base-only feedback cascade and web active-capture onboarding limitations. Existing feedback cascade has no demonstrated normal-flow exact-ID reuse bug and remains a recorded no-migration discrepancy. Active-capture gating is part of FR-8 and is included in the client fix scope. Warm public heads probe followed as well as own supply; earlier evidence question is resolved by source review.

## History

- 2026-11-30: verified initial branch/status and approved artifact hashes. Confirmed old age/seen/cap/cache paths in source. Fetched remote and found six newer main commits, including #270 Home UI/owner changes. Directed implementation owner to integrate current main before editing. Started one Sol high code owner under the Feature playbook.
- Implementation progress: owner reports rebase complete, approved artifacts preserved, backend implementation underway and shared compiler passing. Bun/frozen dependencies installed locally because host lacked them. Docker default context hosts 14 running containers, including existing disposable test DB; owner exclusively runs serial DB gates, primary leaves fixtures idle. Linux image proof remains pending; no heavy build will run on the shared host.
- Verification progress: implementation spans repository/session and both clients. Primary inspected test expectation updates for own seen recovery, new-save edition creation and adapter rejection; these match approved policy. Initial DB fixtures violated profile-handle length and were corrected. Native full-suite run reported save-durable timing failures; attribution remains unverified, owner instructed to preserve evidence and establish baseline/root cause before changing timing. No implementation commit or review readiness claimed yet.
- Owner reports targeted web 137/137 and native Home 17/17, including held acknowledgement, one refill, Undo/failure and zero-library public scenarios. Native controller proof mocks API methods, not HTTP. Isolated save-durable rerun passed 30/30 without timeout changes; original full-suite failures remain in evidence. First full backend attempt had missing COMPOSE_PROJECT_NAME, an HTTP-test method typo and failures during competing client load. Owner is rerunning exact runbook gate without concurrent load. These reported results are not yet independently validated by primary.
- Second backend gate progress: owner reports generated-client real HTTP recovery/open/mark-read/persisted-read_at/exhaustion proof passing; full serial run still active. Fresh contract/client/shared/API/worker builds pass. Client lint reports zero errors with existing warnings. Native discovery explicitly returned `Agent device access is turned off for this environment`; native binary/render acceptance is unavailable, not passed. Additional native provider/navigation/transport A-to-B acknowledgement/refill test awaits DB gate completion. Query plans/timing and rendered acceptance remain open.
- Candidate commits: backend `6d82167de1064f9ccaff2fdcb67f8023c0feed6b`, clients `968168d16389a7c3bce5f82c4f5cb2f41dbdde01`. Primary inspected backend gate2 log showing four successful Turbo tasks, API 427/0; final API feed log 60/0 includes generated-client HTTP and hard-query failure tests. Owner reports shared 580, worker 48, web 138 and native targeted 347 passing, plus expanded SQL service tests 10/10. Native transport test includes real providers/navigation/API-to-fetch account switch, not device proof. SQL plan/five cold-warm fixture observations captured by `scripts/prove-for-you-availability.ts`; no production performance claim.
- Known spec/source discrepancy: existing feedback bookmark foreign key uses ON DELETE CASCADE. After target deletion its exact-ID feedback row does not survive, unlike spec wording; URL suppression does stop. Owner left schema unchanged under approved no-migration scope. Required whole-feature review must assess this; no waiver or acceptance inferred.

## Delivery handoff

- Final reviewed application/package/script diff: 23 files, 1,008 insertions, 116 deletions against effective base. Code remained unchanged after approval. Final bookkeeping is documentation only.
- Spec/prototype approval hashes remain identical to original handoff. Remote main re-fetched after approval and remains `9c0b90f27b7fbe73d748bd756dff34ced518443e`.
- Sol rounds reproduced and fixed five findings. No declined implementation findings. Review usage was not exposed.
- No branch push, PR, merge, deployment or TestFlight occurred. file-pr requires all required tasks/local proof before filing; coverage still contains explicit incomplete rows. Linux images remain mandatory before release even after PR readiness.
- Final local verification: full serial backend 580 shared / 48 worker / 427 API; final targeted API 60 / SQL 10; full native 420 with 2 skips before final numeric completion marker, final affected 54 plus separate native real HTTP proof; final web Home 62 with separate real HTTP proof; types/lints pass. Exact source/check boundaries and failed attempts are retained in evidence.
- Remaining proof is not waived. See coverage.md and evidence/README.md plus round1-client-fixes.md. No production outcome or native distribution claim.
