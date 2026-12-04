# Headline and brief Home — implementation record

> Context: **reference** — Dated requirements or evidence from current main; inspect its named source revision and later amendments before acting.

| | Current state, 2026-11-28 |
|---|---|
| Outcome | Web/native implementation committed locally. All required local gates pass, including fresh inputs, serial DB suites, actual AMD64 images/startups and the exact packaged-browser script at 512 MiB/one CPU. Independent Sol review approved all behavior after3rounds. [PR270](https://github.com/pffreitas/cosmic-dolphin/pull/270) is merged; [production continuation](./production-release.md) owns current web/backend/TestFlight state. |
| Next gate | No remaining production-release gate. Web04e1/API+workerd70 and TestFlight1.0.0(32) are verified complete; see production-release.md. |
| Owner / blocker | Implementation: Sol 6.1 through Codex, xhigh. Parent owns review/delivery. Product and production delivery are complete. Cloud previews remain quota-blocked; local signed iOS32 is available in existing Beta. Final delivery documentation carries the evidence; physical/session limits are explicit. |
| Checkout / branch | /Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/d7fb9cc4-6724843c8975d1fb — headline-brief-home |
| Base | Rebased onto origin/main f134c2afd8e14a399f7e6eb097a912a5cc028f38; original proof base738681fd retained below. |
| Implementation head | b903fbf71fec336ecb61fc59e8d5aa354001c37c; reviewed behavior4ced725f, published feature head8b0dbdbc. Evidence-only delivery status commits follow in [PR270](https://github.com/pffreitas/cosmic-dolphin/pull/270). |
| Authorization | Paulo approved revision4 and implementation, selected Sol/Codex xhigh, then explicitly requested “Full send this pr to prod” on2026-11-28. This authorizes PR270 merge, its web/backend production workflows and production iOS/TestFlight delivery to the existing audience. No data deletion or audience expansion. Earlier child restrictions and PR-only delivery below are historical. |
| Inputs | [Approved revision 4](../2026-11-27-headline-brief-home.md), [prototype](./prototype.html), [approval](./approval.html). Accepted design hashes remain 30194439435e16ce216e4f64c30086eb60c57fc4c97b02b1435b22cfe633887e and d0209bdda855bc1006d7ee2dac014e9466c1d67fb66255a6f43635643ea973a8. No design edits. |
| Durable evidence | [Gates](./evidence/gates.json), [decision trail](./evidence/decisions.tsv), [failed runs](./evidence/failed-runs.txt), [renders and limits](./evidence/README.md) |

## Result and decisions

All finished Home bookmarks use source/age, full headline, selected first sentence, retained actor and one compact wrapping footer. Expand reveals the remainder of that same plain-text field. Page descriptions stay labelled; failed/private/absent states remain honest. Content thumbnails, topic tags, rank-reason disclosure, own saved markers and reading time are absent from Home rows. Server order D,B,C still displays B,D,C. Pick up/progress and Saving now retain their existing surfaces.

The typed PageLikeSubject/PageLikeState boundary queries live counts and viewer membership once after the final page slice, hydrates cloned outgoing bookmark/digest objects and omits deleted subjects. Cached rankings/content/order/cursors remain untouched. Existing TypeSpec fields and like endpoints were sufficient; generated client source and themes are unchanged.

Web expansion and pending Likes live in existing root Redux. Native state lives above virtualized rows in the existing Home edition. Owner epochs, scope generations and operation identity reject stale reads/replies, including A→B→A. Web SDK owner events clear state even away from Home; the native AuthProvider epoch detects transitions React batches into one render. Same-owner token refresh retains expansion. Home comment/feedback transports capture the owner before awaiting credentials. Capture records now retain their initiating owner in the existing Redux state; account transitions clear old rows and reject stale create/preview completions. First-save, Retry and reprocess preserve captured credentials. Same-owner refresh retains pending captures. No new production provider, disk persistence or general scroll restoration was added. The development gallery uses an isolated instance of the existing Redux provider for its synthetic owner.

The byte-identical sentence algorithm trims outer whitespace, preserves interior text and terminal runs/closing punctuation, accepts ASCII boundaries before whitespace/end and CJK terminals without whitespace, and falls back to the whole field for the approved uncertain abbreviations/short tokens. Expansion never reveals overview/key-point content.

The read principles shaped concrete decisions: **Fix root causes** preserved assertions and corrected the clock/bootstrap instead of timeouts; **Model the domain** separated owner epochs, scope generations and operation identity; **Prove it works** separated real provider/transport, simulator and backend receipts; **Build the lever** produced the reusable [layout verifier](../../../scripts/verify-home-rows-layout.js). Parent owns independent review under the explicit no-spawn continuation.

## Coverage references

| Ref | Actual evidence |
|---|---|
| W | [Web Home DOM integration](../../../apps/web/components/feed/__tests__/home-view.dom.test.tsx), 56 tests: real React/Redux/Home/generated-client transport, mocked session/network edges |
| A | [Web adapter/sentence tests](../../../apps/web/components/feed/__tests__/home-data.test.ts), including byte-identical native algorithm |
| N | [Native Home integration](../../../apps/mobile/app/__tests__/home-rows.test.tsx): real Home/Auth/Preferences/Capture/MobileAPI/generated client, mocked session/network/browser edges |
| E | Native [edition](../../../apps/mobile/app/__tests__/home-edition.test.tsx), [navigation](../../../apps/mobile/app/__tests__/home-navigation.test.tsx), [owner transitions](../../../apps/mobile/app/__tests__/home-owner.test.tsx) |
| R | Disposable-DB [repository](../../../packages/shared/src/__tests__/repositories/feed-like-state.repository.test.ts) and [API feed tests](../../../apps/api/src/tests/feed.test.ts), especially “viewer like truth on every page” |
| P | Native [public/reading regressions](../../../apps/mobile/app/__tests__/bookmark-reading.test.tsx), [owner-bound detail transport](../../../apps/mobile/lib/__tests__/detail-api-owner.test.ts), web [public metadata](../../../apps/web/app/s/[slug]/__tests__/shared-metadata.test.ts) |
| C | Native [capture provider](../../../apps/mobile/contexts/__tests__/CaptureContext.test.tsx), [durable save queue](../../../apps/mobile/lib/__tests__/save-queue.test.ts), web [capture state](../../../apps/web/lib/store/slices/bookmarksSlice.test.ts) |
| U | Native [reading-action controller](../../../apps/mobile/lib/__tests__/bookmark-actions.test.ts), E owner tests and P reading tests |
| V | [Browser layout/keyboard](./evidence/web-layout.json), [native token contrast](./evidence/native-token-contrast.json), [simulator renders](./evidence/README.md) |
| F | [Shared fixture](../../../apps/mobile/dev/home-row-cases.json): 33 sentence cases, 20 bookmark cases and a six-source digest |

### Functional requirements

| Requirement | Behavior / verification | Commit |
|---|---|---|
| FR-1 | Source/age → complete title → brief → actor → footer in each scope. W/N every row case; N every-scope hierarchy; V. | edae9228, 8b17ad66, 6dcb8a9f |
| FR-2 | Complete 300-character title, owner routes, encoded public slugs and missing-slug unavailable target. A/W/N/F; P rejects public failure without owner-cache fallback. | edae9228, 8b17ad66 |
| FR-3 | All 33 boundary cases match; single sentence/no boundary/uncertain abbreviation has no Expand. W/N same-field, in-place expansion only. | edae9228, 8b17ad66 |
| FR-4 | Discriminated Cosmic, labelled publisher, headline-only, failed and private states. A/W/N/F; processing remains Saving now in E/V. | edae9228, 8b17ad66 |
| FR-5 | One source/age before title; actor retained. A forwards the exact URL without normalization; W/N original open sends no read write or bookmark navigation; V long-source alignment. | edae9228, 8b17ad66, cf2632b5, 6dcb8a9f |
| FR-6 | Expand first, heart/comments, eligible active Save/Share, trailing More. W/N visible/accessible removals and real Save/Share transport, existing public links only. | edae9228, 8b17ad66 |
| FR-7 | Image-bearing payloads render no Home content image/placeholder. W/N and V zero content-image requests. Actor avatars and digest favicons retain identity/provenance roles. | edae9228, 8b17ad66 |
| FR-8 | One list, no lead/“More for you”; D,B,C → B,D,C. A/W/N explicit order tests. | edae9228, 8b17ad66 |
| FR-9 | Shells, Pick up/progress, capture, ranking, paging, comments, feedback, swipe and Undo retained. E/C/U/P/full suites; W comments/feedback/first-save owner cases; marketing/Explore regressions pass. | 8b17ad66, cf2632b5, 12d52c9b, 708c3cbe |
| FR-10 | Expansion survives refresh/pages/open-return/recycling; clears scope/owner/relaunch. W/N retention, A→B→A, batched native callbacks and web away from Home. | edae9228, 8b17ad66, cf2632b5, c584d83b, 12d52c9b |
| FR-11 | Viewer truth, one pending write, exact reconciliation, failure rollback, stale-read fences and captured credentials. R/W/N; absent viewer field explicitly disabled. | e47e8546, edae9228, 8b17ad66, cf2632b5, c584d83b, 12d52c9b |
| FR-12 | Full summary/key points/terms, all six sources in order and real digest Like; no Comment/Save/Share. Plain web heading, existing native reading target. A/W/N/R. | edae9228, 8b17ad66, cf2632b5 |

### Non-functional requirements

| Requirement | Proof / limit |
|---|---|
| NFR-1 | W asserts zero expansion fetch/storage/navigation. N clears its spy only after awaited feed-cache bootstrap, then asserts zero expansion requests/writes. |
| NFR-2 | R counts one SQL UNION ALL query for typed subjects, zero for empty subjects, one service lookup after the final bounded page. ≤50 is the existing page contract. Deleted subjects omitted; cached objects/content/order/cursors preserved. |
| NFR-3 | W/N held read/write/credentials; E commit audit for private fields/open sheet; W SDK hides old rows before new server props and rejects stale bootstrap. Batched native A→B→A success/failure completions and active web comment/first-save drafts covered. W proves pending capture removal after B feed/A return, ignored held success/failure and same-owner acknowledgment retention. |
| NFR-4 | F's 33 sentence and 20 row cases match both clients. W SSR/hydration starts collapsed then restores memory without mismatch. V: 36 combinations, zero page errors/content-image requests. Native real-component gallery uses the same inputs; separate from API proof. |
| NFR-5 | V checks text ≥4.5:1, controls ≥3:1, target width/height, no clipping/overlap, source alignment, footer order, keyboard rings and Enter/Space at 100/200% equivalent zoom. Native palette 40 pairs pass (minimum 4.859), a live source rect measures 44×44pt, and fresh-launch iOS accessibility-large retains complete digest summary/provenance. Native targets have no overlapping hit slop. No spoken VoiceOver/physical-device claim. |

### Acceptance criteria

| Spec criterion | Evidence |
|---|---|
| FR-1/8 promotion/uniform hierarchy | A/W/N explicit D,B,C → B,D,C; V all scopes. |
| FR-2 every title word/public-only open | F long-title/encoded/missing-slug cases; W/N/P. |
| FR-3 single sentence/no unrelated expansion | All F sentences; W/N exact first/full text, no overview/key points, labelled publisher control. |
| FR-4/5/6 accessible removals/actor/Save/recovery | W/N visible text and accessible labels/control assertions for all F rows. |
| FR-5/7 one source/age above title/no images | A/W/N ordering/counts and original-open spies; V source-band/image checks. |
| FR-9 offline reading rollback/owner Undo/Pick up | U pending Done/Undo failure ordering; E held owner action and navigation/Undo; P reading/offline; E Pick up progress. |
| FR-10 virtualization/pages/refresh/return/pre-paint clearing | N recycling plus real refresh/page/detail return; W remount/refreshed props; W/N/E owner/scope/batched transitions. |
| FR-11 acknowledged likes/pending/error | R warm public bookmark/digest → acknowledged Like → refresh/new service/other viewer; W/N response/rollback truth. |
| FR-12 complete sources/terms/persisted action | A/W/N six ordered sources/terms; W/N generated digest Like endpoint; R persisted membership. |
| Compact-row paragraph | V 320/390/1280 widths, 1×/2×, both themes/all scopes; 12/4 padding, 4px groups, wrapped controls/source targets in existing whitespace; final iOS long-source/large-text renders. |

### Error and edge rows

| Condition | Proof |
|---|---|
| Failed/private | F/A/W/N exclude publisher/hidden overview and retain usable headline/honest recovery note. |
| Missing/revoked slug | F/A/W/N unavailable/encoded public-only targets; P public 404 never borrows private owner cache/detail. |
| Nonpublic own/stale slug | F/A/W/N no Share/publish; W shares only an existing public slug. |
| Missing viewer-liked field | Dedicated F row “a payload without viewer like state shows hearts as unavailable”; A/W/N assert disabled “Likes unavailable.” |
| Viewer query fails | R fails page instead of inventing truth; [server adapter](../../../apps/web/lib/api/__tests__/home-feed-server.test.ts) preserves feed error independently of counts; V retains rows/Retry. |
| Pending refresh/remount | W/N one request/item and older-read fences; root web pending state survives navigation; native Home stays above rows. Scope change discards optimism without a duplicate pending write. |
| Acknowledgment/failure | W/N exact server count/state or pre-write confirmed rollback/error feedback. Ordinary offline actions roll back; no new durable queue. |
| Account/scope during action | W/N/E epoch/generation/operation identity, captured bearer, A→B→A/batched callbacks, active comments/first-save/sheets, pending captures after A return and stale Share feedback. |

### Screen states

| State | Evidence |
|---|---|
| Default/success | W/N row/actions, R warm-cache acknowledgment, V populated gallery. |
| Loading/processing | V real busy text-row skeletons/paging; Saving now fixture; E pending capture acknowledgment. |
| Empty/new reader | V capture input/scope empty; E scope-specific empty/first-save validation. |
| Error/partial | V loaded rows/Retry; server adapter; E cached refresh failure; W/N action errors. |
| Offline | V notice/loaded content; E social availability/cache failure; U/P rollback. |
| Failed/private | F/A/W/N and rendered native gallery recovery cases. |
| Changing owner | W/N/E immediate reset; SDK events away from web Home; native batched epoch. |
| Permission revoked | P public unavailable/no-private-fallback; mocked request edges, no production-session claim. |

## Local gates and lineage

[gates.json](./evidence/gates.json) indexes exact commands/results/logs. Client checks were rerun after final behavior changes. Fresh backend/image proof uses tracked source at 8ddf3f65; [input comparison](./evidence/backend-input-identity.txt) shows no backend/contract/generated-client/manifest/lock changes through 87a875a0.

| Gate | Actual result |
|---|---|
| Web full Vitest | 25 files, 526 tests pass; real Home DOM subset 48. |
| Native full Jest | 44 suites, 409 tests pass; one pre-existing skipped suite/test. |
| Web/native types | Both pass. |
| Web/native lint/tokens | Both pass; 111 existing web warnings, 12 native warnings, zero errors. Generated tokens match three files. |
| Token unit suite | 11 tests pass. |
| Web production build | Next 16.1.6 build/type compilation succeeds. Generated next-env.d.ts route-import churn restored. |
| Fresh frozen install | Pinned Bun 1.3.11 passes after minimal missing DOM-test lock closure repair. Host Bun 1.3.13. |
| Fresh contract/client/shared/API/worker | Full apispec pipeline and compilers pass. Generated client source comparison identical; API includes contract tests. |
| Fresh client baseline | Clean-source web 512/native 404 tests and both types passed at 8ddf3f65. Final clients then pass 526/409 in the current checkout. |
| Serial disposable DB | Shared 39 suites/575 tests; worker 48; final API 31 files/425 tests/3,785 expectations. No assertion/timeout weakening. |
| Actual Linux AMD64 images | Both unmodified Dockerfiles build from clean tracked source; [identities](./evidence/linux-images.json). |
| API startup | Actual image imports client and answers health 200 with fictional config and no business network. |
| Worker startup | Packaged Lightpanda 1.0.2, Nest and real empty local bookmarks queue processor start; health 200 on an internal-only network. |
| Packaged-browser 512 MiB | **PASS:** all eight assertion groups, exact script/AMD64 image, 512 MiB/one CPU/default bridge in an owned Rosetta VZ VM; exit 0, no OOM. [Receipt](./evidence/worker-browser-pass.json). This is translated execution, not native cloud performance. |
| ARM64 fallback | Historical optional portability attempt: pinned binary needs GLIBC_2.38, unmodified Bookworm has 2.36. Dockerfile unchanged; not a remaining gate. |
| Real browser/native render | V matched browser cases and inspected iOS gallery. Synthetic component/runtime proof, separate from API, physical/session/signing evidence. |

Default Colima had eight running containers on a shared 2 GiB/2 CPU VM. Work used an owned headline-brief-proof-20261128 profile (8 GiB, 4 CPUs, 32 GiB disk), preserving the default context and other containers. Owned disposable Postgres used host 55433, first internal 5432 then internal 5433 for existing exact-loopback fixtures in an isolated Linux namespace. All 36 migrations applied only there. The inherited image health check still probed 5432 after the port change; actual readiness on 5433 passed. No production migrations or hosted SDK/pgmq traffic. Worker runtime proof followed truncating suites and owned-queue purge.

[Cleanup receipt](./evidence/cleanup.json): task browser, Metro/Next servers, own device panel claim, six containers and internal network closed. Only the two owned VZ profiles were stopped; their image caches remain available. The additional Rosetta container was removed after its passing receipt was saved. Eight shared container IDs are unchanged. Essential logs/renders are committed here; temporary source archives are optional conveniences.

## Failures and history

[Failed runs](./evidence/failed-runs.txt) preserve failed assertions/diagnosis; [decisions.tsv](./evidence/decisions.tsv) is append-only.

- Native ages drifted because renderRouter resets Jest's clock. Set system time afterward and await actual bootstrap/cache writes before clearing the storage spy. Zero-expansion assertions stayed intact.
- Held scope/refresh cases reproduced stale optimism/base rollback. Test-first corrections added generation/pre-write-base fences. Refreshed web entries now update without losing expansion.
- Frozen installs failed on an unlocked, already-declared DOM-test dependency. Pinned Bun repaired its minimal lock closure.
- Layout checks found undersized actor/provenance targets and inaccurate CSS-only zoom. Calibrated viewport/DPR checks replace that measurement. Disabled web opacity initially reduced contrast to about 1.92; Home keeps readable controls. Native metadata grows 24→32 while titles/briefs remain uncapped.
- SDK tests reproduced web rows surviving until new server props, stale auth bootstrap and comments awaiting B's credentials. Batched native A→B→A reproduced retained expansion/old Like completion. Final owner commits fix the real root/provider/transport boundaries.
- Initial host API DB run had three exact-loopback/fixture-environment failures. AMD64 emulation also hit Bun CPU compatibility, fixture startup and timing failures. Native ARM64 API tests retained original assertions and exact 5433 environment; all 425 pass. First native rerun lacked compiled OpenAPI after a copy attempted nonexistent dist-esm; corrected inputs passed.
- Final Home audit reproduced an unowned global capture list and A first-save using B credentials. Four real-form/provider tests cover capture removal after B/A return, held success/failure and same-owner acknowledgment. The first harness used an unavailable submit helper and an incorrect provisional title; the positive response initially omitted required message. Corrected fixtures preserve the behavioral assertions.
- QEMU user-mode memory run had no assertion output before OOM. ARM64 fallback exposed an existing glibc incompatibility. Existing Rosetta support in a new owned VZ profile ran the same AMD64 image within the original limit. The first copy lacked /app/scripts; directory copy matched the workflow mount. Network-none then passed seven groups but blocked the required example.com HTTPS assertion. The final exact bridge-network run passed all eight groups with no code, assertion, timeout or limit changes. These attempts do not prove native cloud performance.
- Supplemental state verification initially waited for Following in the new-reader hero, then incorrectly treated the DevShell span as a heading. It now waits for the actual label. The final target audit measured ft.com at 38.21875×44px; both platforms now retain target width. Initial detached-node/uppercase-clock probes were invalid measurements. The verifier awaits the real hydrated lowercase update label before measuring.
- Simulator live text-size changes produced inconsistent cached frames. A fresh launch with accessibility-large showed the complete digest summary and all six source links; recorded separately. Live resizing, physical sessions and signing are not certified by these captures.
- A suspected client-remount owner gap did not reproduce: the commit audit passed before editing. useSyncExternalStore is already true on client mounts. The unnecessary guard change was removed; the positive before-paint audit remains as regression evidence.

| Commit | Unit |
|---|---|
| 414866e8 | Approved docs retained. |
| e47e8546 | Live page viewer-like truth and repository/API proof. |
| edae9228 | Web Home rows, adapter, Redux/action boundary. |
| 8b17ad66 | Retained native work completed with real-provider/shared cases. |
| cf2632b5 | Scope replies, refreshed web entries, rollback base/provenance targets. |
| 8ddf3f65 | Missing DOM-test dependency lock closure. |
| 6dcb8a9f | Readable disabled controls/compact wrapped metadata. |
| c584d83b | Native batched owner epochs/held Like tests. |
| 12d52c9b | Live web root owner, private remount, captured comments/feedback. |
| 708c3cbe | Owner-bound Home capture/preview state, stale completion fences and first-save transport proof. |
| 3ae86d92 | Minimum source target width on both platforms and shared short-domain case. |
| 87a875a0 | Positive before-paint owner audit on client remounts; no speculative guard change. |

Native UI implementation was inherited before its real-provider suite; it was retained and proven instead of recreating it to manufacture an initial red. New scope/owner/capture corrections were reproduced before production edits.

Continuation began at edae9228 plus dirty native files and retained that work. The earlier Opus owner stopped on quota while diagnosing clock/storage failures. Paulo selected Sol/Codex xhigh on 2026-11-28; scope, authorization and review ownership did not reset. Parent landing branch 775674e and dirty files were untouched. Unknown .Jules/sentinel.md remains untracked/unstaged; ownership was not established, so it was neither removed nor included.

No new reviewer/council/tasks record was created. Trail claims were audited against this run's tool receipts; no workspace transcript was exposed. Parent's independent whole-feature/trail review remains pending under the no-spawn instruction. No user confirmation was requested.

## Parent review and rebase

Main branding/share-sheet changes were integrated by a clean rebase. Original13 units map unchanged to reachable commits; backend proof source8ddf3f65 is equivalent to455e6099 for backend/contracts/client/lock/manifest inputs. Later backend edits remove narration comments only; emitted code identity passed for all14 touched files. Existing image/DB evidence remains historical and is not claimed as a new execution.

Round1 reviewed dab3729f against f134c2af and requested changes: S1 unbroken brief overflow; S2 confirmed hearts masking later unsequenced server refreshes. Client fix b1c42356 wraps both text sources and uses an existing owner-bound client page read stamped before awaiting; request leases fence owner/scope/input revisions. Pending writes and newer acknowledgments retain precedence; failed server reads retain loaded rows and Retry refreshes the feed rather than paging. No endpoint/provider/storage/summary change. Offline refresh waits for connectivity. Two long-token cases join the shared fixtures.

[Parent checks](./evidence/parent-review/checks.json) record web536 tests, native411 plus one existing skip, both lint/types, web build, and36browser layouts with20rows each, zero geometry/page/image failures. [Layout](./evidence/parent-review/layout.json) and red/green logs retain actual assertions. The root closed only its own browser/server. Round2 resolved S1/S2 and identified S3, current private like data disclosed after Unshare through a cached followed subject. Fix b903fbf7 adds owner-or-current-public access to the same bounded SQL query. A measured red fixture returned private count73; the corrected warm head and cursor omit that subject while the owner still receives private truth. No additional query, endpoint or cache rewrite. Public archive eligibility is unchanged because archive does not revoke the public detail contract. Parent round3 approved the final behavior at4ced725f against main f134c2af. The same3-round ledger was preserved; no extension or unresolved blocker/should. Token/cost usage was not exposed.

Fresh backend proof at b903fbf7 passes frozen Bun1.3.11 installation, full contract/client/shared/API/worker compilation, serial shared576/worker48/API425 tests, both actual AMD64 images and startup/health200, and all8packaged-browser groups at512MiB/oneCPU with no OOM in the owned Rosetta VM. Generated client comparison is identical. API tests use native ARM64 Bun1.3.11 with retained Linux dependency cache and current source/generated inputs; the exact-loopback fixture database is isolated in its container namespace. Current receipts are in [parent checks](./evidence/parent-review/checks.json). A first reset and smoke probe preceded actual readiness, and the first new test slug exceeded its12-character contract; corrected fixtures pass without assertion or timeout changes.

## Delivery and retained work

The parent invokes the Cosmic Feature PR delivery step for the approved implementation. Publication is a feature PR only; merge, production migration/deployment, TestFlight and audience activation are outside this run. All behavior and local proof are approved; CI remains the later merge gate. [Review ledger](./evidence/parent-review/review-ledger.json) and [final review](./evidence/parent-review/sol-round3.md) identify the exact candidate. Evidence-only status edits after review do not change approved behavior.

Image-bookmark card design is explicitly deferred by Paulo; unassigned follow-up is to spec a separate image card before reintroducing content thumbnails. Physical/session/signing, live spoken accessibility/text resizing, Android and native cloud performance require their own release proof; no prior beta waiver is applied. No new in-scope tech debt identified. [Parent cleanup](./evidence/parent-review/cleanup.json) removes only task-owned containers/network and stops both owned profiles, preserving caches, the active PR checkout, unrelated parent landing changes and the unknown sentinel. The shared eight containers remain running with the sameIDs.

PR270 was created ready for review from headline-brief-home to main, published head8b0dbdbc5d85c38e9015c6da893d38370a1dfdd8. Initial status had2pending checks,0failed checks and no submitted reviews. This final record update changes only delivery metadata; feature behavior remains identical to reviewed4ced725f. The PR-only outcome is ready to close; the parent thread remains open and no merge/release is claimed. Next release owner is Paulo, with exact-head CI/review and the release runbook as gates. Rebuildable parent archive directories/tars were removed after durable proof promotion; retained image caches and active PR checkout support review.

## Production release continuation

Paulo requested “Full send this pr to prod” on2026-11-28, extending the PR-only endpoint. The existing approved Cosmic Feature contract, coverage and3-round Sol ledger remain the plan; no new implementation or planning phase is being invented. Current main f134c2af is unchanged, feature head1948715b has2green PR checks and0unresolved threads. Independent shipping verification runs the approved web/native outcome at the exact candidate, separate from the already-approved code review. Production gates are guarded squash merge, exact merged-SHA backend/web workflows and runtime health/queue evidence, then one production iOS build/submission with Apple processing and existing TestFlight group assignment. No physical/session/signing/performance claims are inferred from prior fixtures. Parent owns release and continuations; no release mutation has run yet.
