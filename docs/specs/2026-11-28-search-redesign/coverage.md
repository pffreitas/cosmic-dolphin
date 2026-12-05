# Search implementation coverage

> Context: **active** — Search requirement coverage and remaining implementation proof.

This ledger covers [approved r13](../2026-11-28-search-redesign.md). It separates implementation and targeted behavioral evidence from activation qualification. The Lead inspected the named test cases, local runtime receipts and current source. The integrated core candidate and independent review remain pending; no row below grants activation, merge or deployment. Missing physical/human evidence remains open.

Evidence keys refer to these actual artifacts:

- **C** — [Real PostgreSQL corpus, ranking, revision, writer and evidence tests](../../../packages/shared/src/__tests__/services/search-v2.test.ts).
- **H** — [Authenticated HTTP walking tests](../../../apps/api/src/tests/search-v2-walking.test.ts); **A** — [held auth/SQL/model transport, terminal and limiter tests](../../../apps/api/src/tests/search-v2-transport.test.ts).
- **W** — [Web state/history tests](../../../apps/web/lib/search/__tests__/search-state.test.ts); **WD** — [actual DOM controls](../../../apps/web/components/search/__tests__/search-view.dom.test.tsx); **WW** — [generated transport ownership](../../../apps/web/lib/search/__tests__/transport.test.ts); **WS** — [strict SSE decoder](../../../apps/web/lib/search/__tests__/stream.test.ts).
- **N** — [Native controller tests](../../../apps/mobile/lib/__tests__/search-controller.test.ts); **NP** — [real provider/screen tests](../../../apps/mobile/contexts/__tests__/SearchContext.test.tsx); **NH** — [native history](../../../apps/mobile/lib/__tests__/search-history.test.ts); **NO** — [cached metadata](../../../apps/mobile/lib/__tests__/search-offline.test.ts); **NS** — [compact filter/large-vocabulary controls](../../../apps/mobile/components/search/__tests__/SearchSheets.test.tsx); **NW** — [native SDK/SSE/auth cancellation](../../../apps/mobile/lib/__tests__/search-v2.test.ts).
- **P** — [API request privacy](../../../apps/api/src/tests/search-privacy.test.ts), [retained legacy provider-error privacy](../../../apps/api/src/tests/legacy-search-privacy.test.ts), and [web navigation analytics](../../../apps/web/lib/search/__tests__/telemetry.test.ts).
- **R** — [publication readiness tests](../../../scripts/search-release/readiness.test.ts), [qualification intake tests](../../../scripts/search-release/qualification.test.ts), and [receipt protocol](../../../scripts/search-release/README.md).
- **Q** — [frozen corpus/key](../../../scripts/fixtures/search/corpus-and-key-v1.json), [bounded evaluator](../../../scripts/evaluate-search.ts), and [recorded development failures](evidence/development-smoke/).
- **V** — [dated runtime/build receipt index](verification.md), including actual desktop/touch web and available native simulator/emulator observations. Fixture model/auth/originals are synthetic. This proves those interactions, not model quality, physical behavior or spoken AT.
- **UI-W** — [web Search](../../../apps/web/components/search/search-view.tsx), [Filters](../../../apps/web/components/search/search-filters.tsx), [Preview](../../../apps/web/components/search/search-preview.tsx), [Answer](../../../apps/web/components/search/search-v2-answer.tsx); **UI-N** — [native Search](../../../apps/mobile/app/search.tsx), [Sheets](../../../apps/mobile/components/search/SearchSheets.tsx), [Answer](../../../apps/mobile/components/search/SearchAnswer.tsx).

Web UI026b7f2e and native filter44932079 have passing client checks and diagnostic surface receipts. Core tests listed here are integrated working-tree proof; final commit, exact image and whole-feature review accounting follows in implementation.md. A source composition closes neither physical nor human acceptance.

## Requirements and acceptance criteria

| ID | Required behavior / proof | Test or receipt | Candidate / status |
| --- | --- | --- | --- |
| G-1 | Intended save recovered in 18/20 tasks within 60s, at least 4/5 per platform — Independent answer key and observed reader opening | Q related-only recovery and V recognition/reader observations | Open: development recovery14/20; human task success unmeasured |
| G-2 | 100% deterministic eligible coverage; no duplicates/missing saves across unchanged pages — Real API/disposable DB fixtures | C unchanged identity pagination; V controlled ten-owner identity run | DB/controlled identity proof passes; review pending |
| G-3 | Evidence trust — NFR-5 plus citation/source resolution | C/WS/NW original immutable evidence; Q human grounding absent | Source contracts pass; heldout human grounding open |
| G-4 | Current owner/intent integrity — NFR-4 | C/W/WW/N/NP/NH adversarial owner and attempt/run tests | Targeted ownership tests pass; final review pending |
| FR-1 | Start every fresh Search entry globally over the authenticated owner's library. | W global entry; NP owner/prefill reset; V Home/Library entry | Mapped tests; review pending |
| FR-2 | Offer one persistent global header Search entry, one search-only field on Search, explicit submission, and retrieval-only desktop quick launch. | WD explicit controls; V desktop launcher/shortcut/header/URL Find; NP native header | Mapped tests; review pending |
| FR-3 | Distinguish editable draft from committed intent in displayed results/answers. | W/NP draft versus intent; V native Apply preserves unsent draft | Mapped tests; review pending |
| FR-4 | Find every owned non-deleted save using available metadata, descriptions, summaries, notes and full stored article text. | C late body/notes/archive/current edits; NO cached field bounds; WD labels | Mapped tests; review pending |
| FR-5 | Search acknowledged current writes without user reprocessing. | C acknowledged legacy edits, owner/source conflicts and atomic publication; processor regression suite | Mapped tests; review pending |
| FR-6 | Rank eligible distinct saves with truthful literal/Related classification and evaluated admission. | C save-level dedup/admission; Q threshold calibration remains open | Mapped tests; review pending; qualification open |
| FR-7 | Offer deliberate collection/topic, tag, read-state, saved-date and archive refinements. | C descendant scope; W/N owner-wide facet paging; NS staged Cancel/Back and full paths; V Apply | Mapped tests; review pending |
| FR-8 | Continue matches with loaded counts and explicit changed-corpus refresh. | C unchanged distinct pagination; W/N same-cursor Retry and changed-corpus refresh; V web21-row continuation | Mapped tests; review pending |
| FR-9 | Explain matches with field-labelled evidence and recognition/status metadata. | C Unicode/excerpt windows; WD field labels; V real row/status/source rendering | Mapped tests; review pending |
| FR-10 | Provide separate Open save and Preview match actions. | WD/NP independent actions; V normal reader Open/Back and exact Preview | Mapped tests; review pending |
| FR-11 | Run explicit Ask for committed query/scope using original article passages only. | C trusted pasted article and metadata-only exclusion; W/N no automatic Ask; V scoped original source | Mapped tests; review pending |
| FR-12 | Attribute answers with numbered named sources and inspectable evidence. | WS/NW immutable source/run/marker validation; WD same-domain names; V original source preview | Mapped tests; review pending |
| FR-13 | Keep Ask editable, stoppable, retryable and terminally classified. | W/N late-chunk rejection and new runs; WS/NW corruption/EOF; A actual transport abort; V both native Stop | Mapped tests; review pending |
| FR-14 | Distinguish complete, limited, empty and failed retrieval with direct recovery. | C honest zero-row arm failure; W/N limited versus failed and retained rows | Mapped tests; review pending |
| FR-15 | Fence private state/completions by owner, intent and attempt/run. | C wrong owner/cursor/source; W/WW/N/NP/NH held owner/token/run/storage completion tests | Mapped tests; review pending |
| FR-16 | Restore deliberate current Search intent/place during reader return or refocus. | W/N reader snapshots; V web4361px return and both native reader Back without keyboard/Ask restart | Mapped tests; review pending |
| FR-17 | Keep bounded, owner-isolated local committed-query history with remove/clear. | W/NH10-record/30-day bounds, deletion generations/quarantine; V web logout and native remove/clear/signout | Mapped tests; review pending |
| FR-18 | Provide platform-specific offline Find while keeping Ask online. | W same-intent offline retention; NO owner/private-field/unknown-filter bounds; V Android actual offline/reconnect | Mapped tests; review pending |
| FR-19 | Support accessible controls, activation, focus and announcements. | WD/NP/NS controls and focus; V themes and named large-text settings; spoken AT remains open | Mapped tests; review pending; qualification open |
| FR-20 | Adapt Search to desktop, touch web and full-height native navigation. | UI-W/UI-N responsive/full-height composition; V desktop/touch and native Back/filter controls | Mapped tests; review pending |
| FR-21 | Enforce explicit query/page/time/rate/model-work bounds. | C Unicode/token limits; H request validation; A per-owner limits/deadlines/transport; WS/NW frame bounds | Mapped tests; review pending |
| FR-22 | Protect private entry with usable authentication recovery. | W/WW/NP unknown/lost auth and explicit recovery; NH purge quarantine; V actual web/iOS signout | Mapped tests; review pending |
| AC-FR-1 | Home/Library/collection entry is global idle, including Archive; no passive context prefill. | FR-1 evidence | Mapped tests; review pending |
| AC-FR-2 | One header entry; URL Find never captures. Desktop launcher/shortcut transfer explicit query; native full-height route. | FR-2 evidence | Mapped tests; review pending |
| AC-FR-3 | Dirty draft disables Ask; Apply uses committed query and preserves unsent words. | FR-3 evidence | Mapped tests; review pending |
| AC-FR-4 | Pending/failed/archive/private saves keep available-field coverage; notes never become article evidence. | FR-4 evidence | Mapped tests; review pending |
| AC-FR-5 | Next Find sees acknowledged owner/worker edits; source/enrichment/owner fences preserve conflicts. | FR-5 evidence | Mapped tests; review pending |
| AC-FR-6 | Deduplicate saves before limits; nearest rank alone cannot admit Related. | FR-6 evidence | Mapped tests; review pending; qualification open |
| AC-FR-7 | Parent includes children; full paths; owner-wide pageable vocabulary; Cancel commits nothing; Reset keeps query. | FR-7 evidence | Mapped tests; review pending |
| AC-FR-8 | Counts mean loaded; unchanged continuation is complete/distinct; arm/cursor errors preserve identity and coverage. | FR-8 evidence | Mapped tests; review pending |
| AC-FR-9 | Field-labelled phrase-containing recognition window; Unicode spans and title/domain/date/path/read/archive/processing/private status. | FR-9 evidence | Mapped tests; review pending |
| AC-FR-10 | Open existing reader normally; separate Preview; launcher hit has one navigation target. | FR-10 evidence | Mapped tests; review pending |
| AC-FR-11 | No automatic Ask; pasted articles qualify; notes/descriptions/briefs/metadata do not; visible page never limits Ask. | FR-11 evidence | Mapped tests; review pending |
| AC-FR-12 | Number/title/domain distinguish same-domain sources; immutable citation bindings; changed source recovery. | FR-12 evidence | Mapped tests; review pending |
| AC-FR-13 | Editable query, explicit new-run Retry and Stop; classify fragmented SSE/EOF/background and preserve incomplete text. | FR-13 evidence | Mapped tests; review pending |
| AC-FR-14 | Limited zero is not exhaustive empty; failed arms retain honest coverage with direct Retry. | FR-14 evidence | Mapped tests; review pending |
| AC-FR-15 | Owner switch during draft/sheet/auth/request/stream/storage clears memory synchronously and rejects late completions. | FR-15 evidence | Mapped tests; review pending |
| AC-FR-16 | Reader return restores deliberate query/filter/loaded place without keyboard/Ask restart; history replay is explicit. | FR-16 evidence | Mapped tests; review pending |
| AC-FR-17 | Replay promotes; retries/Ask do not; max10/30days local query/filter-only history. | FR-17 evidence | Mapped tests; review pending |
| AC-FR-18 | Cache-empty is not Library-empty; unknown constrained metadata excluded/disclosed; explicit reconnect Retry. | FR-18 evidence | Mapped tests; review pending |
| AC-FR-19 | Named44px controls, keyboard/IME, phase announcements, themes/scaling and focus return; spoken AT qualification distinct. | FR-19 evidence | Mapped tests; review pending; qualification open |
| AC-FR-20 | Desktop adjacent answer/results; touch reachable results; native Back keyboard→sheet→route. | FR-20 evidence | Mapped tests; review pending |
| AC-FR-21 | Reject invalid/over-budget work without truncation or automatic paid retry. | FR-21 evidence | Mapped tests; review pending |
| AC-FR-22 | Unknown/lost auth hides private state; explicit sign-in/purge recovery remains owner-bound. | FR-22 evidence | Mapped tests; review pending |
| NFR-1 | Query ≤500 Unicode code points and ≤2,000 UTF-8 bytes. Default page 20, maximum 50. Serialized page ≤500,000 UTF-8 bytes. Request ≤64KiB, cursor ≤24KiB, SSE frame ≤128KiB, complete stream ≤1MiB. — Boundary/serialization tests, including escaping, long words and Unicode. | C/H/A boundary serialization and WS/NW malformed/Unicode/size tests | Implemented / targeted proof; final review pending |
| NFR-2 | API complete/degraded Find p95≤3s, semantic arm≤2s, request hard deadline3s. Ask first attributed prose p95≤8s, run≤60s, output≤1,024 tokens, context≤16,000 code points, ≤8 saves ×2 passages. — Linux API/DB and actual proxy/client timing, 50ms RTT/5Mbps, 10k saves/250k chunks per owner, ten concurrent owners. Larger observed owner corpus also tested. | V controlled Linux/proxy/SDK repeated/larger workload | Controlled Find passes with broad semantic degradation; real-prose qualification open |
| NFR-3 | Find 60/minute and Ask 5/minute per owner per API instance. Client permits one active Ask. Cancellation reaches database/model transport within 1s in fixtures. — Existing limiter and held-transport proofs. Replica multiplication is disclosed; this is no global billing cap. | A actual held auth/SQL/model transport and limiter; W/N one active run | Actual transport tests pass; final review pending |
| NFR-4 | Zero cross-owner/stale-intent admissions, evidence-version mismatches, duplicate/missing unchanged-corpus pages, and unclassified stream terminations. — Real provider/navigation/transport adversarial proofs. | C/H/A/W/WW/N/NP/NW adversarial ownership/revision/continuation/terminal tests | Targeted proofs pass; exact final-source review pending |
| NFR-5 | Held-out semantic Precision@5≥0.90, intended-save Recovery@5≥18/20 related-only queries, no-evidence Ask abstention ≥19/20, grounded cited claims≥0.95. — Frozen independent answer key and human grounding judgments under §8.2. | Q frozen development/heldout evaluator and immutable human judgment schema; R intake | Open: development recovery14/20; no qualified heldout/human judgments |

## Error and recovery behavior

| ID | Condition | Test or receipt | Candidate / status |
| --- | --- | --- | --- |
| E-1 | Blank/Clear (§8.6) | W/N Clear keeps deliberate filters; C over-budget rejection | Mapped tests; review pending |
| E-2 | Foreign/deleted collection or save / 404 `NOT_FOUND`, no existence disclosure or unfiltered fallback. Removed history filter requires explicit reset. / (§8.6) | C foreign/deleted scope and removed-collection citation; W/N explicit reset, no unfiltered fallback | Mapped tests; review pending |
| E-3 | Cursor malformed/wrong owner / 400 `INVALID_CURSOR`. Expired410 `CURSOR_EXPIRED`. Revision/policy/index/key mismatch409 `RESULTS_CHANGED`; retain labelled older rows, offer Refresh from page 1. / (§8.6) | C token authentication/expiry/revision/current-owner; W/N retained rows and Refresh | Mapped tests; review pending |
| E-4 | One arm fails / 200 limited with named arm failure, including zero hits. Retry restarts page 1. Both fail503 `SEARCH_UNAVAILABLE`. Deadline with no completed arm504 `SEARCH_TIMEOUT`. Later-page failure retains earlier rows and retries same cursor. / (§8.6) | C degraded zero, failed continuation and reserved literal deadline; W/N coverage preservation | Mapped tests; review pending |
| E-5 | Ask revision changes / 409 `RESULTS_CHANGED` before headers, or terminal error after start; retain incomplete attributed prose and require Refresh/new Ask. Recheck before sources, each sentence and terminal. / (§8.6) | C revision-bound Ask; W/N terminal changed-result classification | Mapped tests; review pending |
| E-6 | Evidence source/scope changes / 409 `EVIDENCE_CHANGED` or410 `EVIDENCE_EXPIRED`: remove the rejected quote and offer Refresh results; never renew it by retrying the rejected token. Refresh closes preview/old answer and issues a new cursor-free Find for the same committed owner/intent, preserving unsent draft and scope. Use returned anchor/revision and fresh-hit evidenceToken; absent saves have no stale fallback. Current answers require an explicit new Ask/new run. Never substitute fresh Find evidence into old numbered citations. Transient Retry may reuse a valid token; offline retained quotes are historical. / (§8.6) | C changed source/scope token; W/N rejected quote removal and fresh Find preserving draft; WS/NW immutable citation binding | Mapped tests; review pending |
| E-7 | History deletion failure (§8.6) | W/NH dispatched-write ordering, quarantine/bootstrap and repeated owner-bound Retry | Mapped tests; review pending |
| E-8 | Auth/rate/dependency / 401 `AUTH_REQUIRED` clears private state, sign-in recovery.429 `RATE_LIMITED` with integer Retry-After.503 `CAPABILITY_UNAVAILABLE`/`ASK_UNAVAILABLE`; keep current scope, no legacy unfiltered Ask. / (§8.6) | H auth/unavailable bounds; A limiter integer Retry-After; W/NP private reset and recovery | Mapped tests; review pending |
| E-9 | Stream corruption/EOF/Stop/background (§8.6) | WS/NW fragmented UTF8/CRLF/multiline/EOF/limits; N/NP background; A server terminal/abort; V native Stop | Mapped tests; review pending |
| E-10 | New draft/committed intent (§8.6) | W/NP draft gate and Apply; V natural append and committed filtered search | Mapped tests; review pending |
| E-11 | Missing v2/rollback (§8.6) | N capability404 cached fallback; UI-W unavailable composition; R hard publication guard | Mapped tests; review pending |

## Platform screens and states

Each family maps its applicable states to these compositions and targeted tests. State rows inherit that family evidence; runtime qualification is limited to V's observed cases.

| Family | Source / test / runtime evidence |
| --- | --- |
| S1 | Desktop global-command-dialog; W/WW; V launcher/header/shortcut |
| S2 | UI-W + W/WD/WS; V desktop |
| S3 | UI-W + W/WD/WS; V touch |
| S4 | UI-N + N/NP/NO/NW; V available native devices |
| S5 | UI-W Filters/UI-N Sheets + W/N/NS; V staged Apply, large-text, Back |
| S6 | UI-W/UI-N Answer + W/N/WS/NW/A; V native Stop and sources |
| S7 | UI-W Preview/UI-N Sheets + W/N/NP; C revision; V original preview |
| S8 | Existing reader regression suites + W/N restoration; V normal Open/Back |
| S9 | Existing auth + W/NP/NH; V web/iOS signout and private-hidden recovery |


| ID | Screen / state | Test or receipt | Candidate / status |
| --- | --- | --- | --- |
| S-1.default | Commands/recents | S1 | Mapped |
| S-1.loading | Preview | S1 | Mapped |
| S-1.empty | No preview hits | S1 | Mapped |
| S-1.error | Retry/See all | S1 | Mapped |
| S-1.offline | Navigation only | S1 | Mapped |
| S-1.partial | Limited preview | S1 | Mapped |
| S-1.success-permission | Single-target hits / S-9 | S1 | Mapped |
| S-2.default | Idle/recents | S2 | Mapped |
| S-2.loading | Rows | S2 | Mapped |
| S-2.empty | No matches | S2 | Mapped |
| S-2.error | Find Retry | S2 | Mapped |
| S-2.offline | Retained rows | S2 | Mapped |
| S-2.partial | Limited/page change | S2 | Mapped |
| S-2.success-permission | Continuation / S-9 | S2 | Mapped |
| S-3.default | Idle/recents | S3 | Mapped |
| S-3.loading | Rows | S3 | Mapped |
| S-3.empty | No matches | S3 | Mapped |
| S-3.error | Find Retry | S3 | Mapped |
| S-3.offline | Retained rows | S3 | Mapped |
| S-3.partial | Limited/page change | S3 | Mapped |
| S-3.success-permission | Active Search / S-9 | S3 | Mapped |
| S-4.default | Idle/Back | S4 | Mapped |
| S-4.loading | Rows/cache | S4 | Mapped |
| S-4.empty | Matches/cache empty | S4 | Mapped |
| S-4.error | Find/cache Retry | S4 | Mapped |
| S-4.offline | On this phone | S4 | Mapped |
| S-4.partial | Cached subset | S4 | Mapped |
| S-4.success-permission | Continuation / S-9 | S4 | Mapped |
| S-5.default | Chosen values | S5 | Mapped |
| S-5.loading | Choices | S5 | Mapped |
| S-5.empty | No choices | S5 | Mapped |
| S-5.error | Retry/Cancel | S5 | Mapped |
| S-5.offline | Cached choices | S5 | Mapped |
| S-5.partial | Missing metadata | S5 | Mapped |
| S-5.success-permission | Apply/Cancel / dismiss | S5 | Mapped |
| S-6.default | Hidden | S6 | Mapped |
| S-6.loading | Sources/stream/Stop | S6 | Mapped |
| S-6.empty | Abstention | S6 | Mapped |
| S-6.error | Ask Retry | S6 | Mapped |
| S-6.offline | Historical received text | S6 | Mapped |
| S-6.partial | Incomplete | S6 | Mapped |
| S-6.success-permission | Numbered sources / remove | S6 | Mapped |
| S-7.default | Exact excerpt | S7 | Mapped |
| S-7.loading | Evidence | S7 | Mapped |
| S-7.empty | No passage | S7 | Mapped |
| S-7.error | Retry | S7 | Mapped |
| S-7.offline | Historical excerpt | S7 | Mapped |
| S-7.partial | Source changed | S7 | Mapped |
| S-7.success-permission | Open/Close / remove | S7 | Mapped |
| S-8.default | Existing reader | S8 | Mapped |
| S-8.loading | Existing | S8 | Mapped |
| S-8.empty | Existing | S8 | Mapped |
| S-8.error | Existing | S8 | Mapped |
| S-8.offline | Existing cache | S8 | Mapped |
| S-8.partial | Content limit | S8 | Mapped |
| S-8.success-permission | Normal open/return / owner rules | S8 | Mapped |
| S-9.default | Sign in | S9 | Mapped |
| S-9.loading | Bootstrap | S9 | Mapped |
| S-9.empty | N/A | S9 | Not applicable by spec |
| S-9.error | Sign-in/purge Retry | S9 | Mapped |
| S-9.offline | Recovery | S9 | Mapped |
| S-9.partial | N/A | S9 | Not applicable by spec |
| S-9.success-permission | Authorized Search / signed out | S9 | Mapped |

## Additional contract and implementation gates

| ID | Gate | Test or receipt | Candidate / status |
| --- | --- | --- | --- |
| T-1 | TypeSpec/generated client and accurate legacy wire compatibility (§8.4) | TypeSpec source and generated SDK e4471902; H walking path; retained legacy privacy/wire tests | Mapped tests; review pending |
| T-2 | Canonical literal normalization, authoritative dirty fallback, scope-before-ranking and RRF admission (§8.2) | C full canonical fields, Unicode offsets, dirty fallback, scoped ranking and dedup; current projection/service source | Mapped tests; review pending |
| T-3 | Authenticated revision-bound cursors, evidence tokens, Float32 vector carry and repeatable-read continuation (§8.4) | C encrypted current-owner tokens/continuations; Float32 carry codec and repeatable-read service source | Mapped tests; review pending |
| T-4 | All-writer source/enrichment/owner revision triggers, legacy invalidation, atomic chunk publish and no-paid repair (§8.4) | C all-writer revisions/legacy chunk invalidation/source/owner fence/atomic whole generation; additive migration and processor regression suite | Mapped tests; review pending |
| T-5 | Immutable numbered evidence, sentence validation, abstention marker and terminal source accounting (§8.2/8.4) | C article-only Ask; claim-buffer tests; WS/NW immutable source-before-prose/terminal accounting | Mapped tests; review pending |
| T-6 | History deletion generation, quarantine and sign-in purge sequencing (§8.4/8.6) | W/NH/NP history generation, queued write ordering, quarantine and sign-in purge; V logout | Mapped tests; review pending |
| T-7 | Private logs/analytics/URL/referrer/cache suppression on initial and changed routes (§8.7/8.8) | P; WW no-store/no-referrer; Next private-route logging config; legacy errors have real log spies | Mapped tests; review pending |
| T-8 | Frozen development/held-out policy calibration and positive controls (§8.2) | Q development/heldout split and immutable claim hashes; R human-only signed qualification | Open qualification; implementation/protocol present |
| T-9 | Fresh compiler/client inputs and Linux API/worker images/startup (§8.9) | V generated/typecheck/client builds and working-tree Linux image startup; final-commit rebuild pending | Working-tree builds pass; final-image proof pending |
| T-10 | Compatibility matrix and same-SHA backend receipt gating hard web publication (§8.9) | R same-SHA/signature/freshness/current-backend publication rejection; no receipt fabricated or publication attempted | Mapped tests; review pending |
| T-11 | Physical iOS/Android, actual proxy incremental/abort/EOF, spoken accessibility and reader return (§8.9) | V local diagnostic web/native incremental/Stop/reader return; physical/proxy/spoken evidence absent | Open qualification; implementation/protocol present |
| T-12 | Owner-private capability readiness, startup control/key validation and honest absent-vector coverage (§8.4) | C current generation/model admission and owner-private capabilities; H typed unavailable recovery; startup/key validation source | Mapped tests; review pending |
