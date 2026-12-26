# Search redesign

> Context: **active** — Approved Search redesign requirements, Studio/header-only amendments and implementation authority.

| | |
|---|---|
| Status | Approved |
| Date | 2026-12-04 |
| Owner | Paulo Freitas |
| Council | PM ✅ · Architect ✅ · Designer ✅ · contracts r11; r13 Studio/header amendments approved by user |
| Generated with | `/Users/paulo.freitas/.agents/skills/spec/SKILL.md` · sha256:4b7583f6a81b9aef4c6e3fbc2dd1eca7411ada5545d48f0ef1fb90689868bbd1 |
| Revision | r13 · code `775674e33316acd807d08ec41c21cea2be20a81e` |
| Links | [Audit](../audits/search/2026-11-28/inventory.md) · [Prototype](./2026-11-28-search-redesign/prototype.html) · [Approval](./2026-11-28-search-redesign/approval.html) |

Code references are to cosmic-dolphin at the revision above; remote release facts are labelled separately.

## 1. Summary

Search will help owners recover saved ideas on desktop web, mobile web, iOS and Android. Fresh entry searches their whole library. Deliberate filters narrow Find and explicit Ask together. Labelled excerpts explain matches; original article passages support numbered, inspectable answers. Retrieval and indexing repairs distinguish unavailable, incomplete and exhausted coverage. The prototype demonstrates interaction, not production retrieval or native transport.

**Decisions to review:** D-4 results before Ask; D-8 broad Find/article-only evidence; D-10 bounded offline coverage; D-11 global entry; D-13 exact scoped ranking and evaluated admission.

## 2. Problem and goals

People cannot reliably recover saves when stale indexes, candidate caps or silent failures omit them. The audit records **45 findings: 25 defects, 19 gaps and one risk**, not 45 observed production failures. Evidence includes filtering after retrieval caps, chunk limits before save deduplication, stale/partial indexing, unscoped automatic web Ask and broken native stream framing (§3).

Targets are accepted for this design; baselines remain unmeasured.

| ID | Outcome / target | Measurement |
|---|---|---|
| G-1 | Intended save recovered in 18/20 tasks within 60s, at least 4/5 per platform | Independent answer key and observed reader opening |
| G-2 | 100% deterministic eligible coverage; no duplicates/missing saves across unchanged pages | Real API/disposable DB fixtures |
| G-3 | Evidence trust | NFR-5 plus citation/source resolution |
| G-4 | Current owner/intent integrity | NFR-4 |

**Primary outcome test:** recall a late-body phrase, narrow deliberately, recognize evidence, open the intended save, return and inspect an explicitly requested answer's source (FR-1,4–16). Equal counts hiding omitted identities, an outage labelled empty or notes presented as article evidence fail.

**Non-goals:** article/topic-specific Ask, suggestions, synced or answer history, new downloads/full offline indexes, public search, format/source/reading-time facets, exact facet totals, paragraph jumps, new vendors and bulk/swipe/reading actions in Search. Capture, public Explore, navigation commands and reader jobs remain separate.

## 3. Current state

| Constraint in current code | Evidence |
|---|---|
| Scope filtering follows candidate limits; vector chunk limits precede save deduplication. | `packages/shared/src/services/search.service.ts:220`, `:414`; `packages/shared/src/repositories/bookmark.repository.ts:774` |
| Indexes omit notes and most body text; owner edits leave them stale. | `packages/shared/src/services/bookmark.processor.service.ts:732`; `packages/shared/src/services/bookmark.service.ts:171` |
| Web reader receives generated summary; native content blocks lack stable IDs. | `apps/web/components/bookmark/detail/detail-data.ts:149`; `packages/apispec/bookmarks.tsp:9` |
| Native streaming uses global fetch and incomplete framing. | `apps/mobile/lib/api.ts:498` |
| SDK54 bundled `expo/fetch` supports incremental bodies and AbortSignal in source; device/proxy behavior is unproved. | `node_modules/expo/src/winter/fetch/FetchResponse.ts:24` |
| Legacy bookmark search logs queries; web gtag does not suppress automatic page views. Runtime disclosure is unverified. | `apps/api/src/routes/bookmarks.ts:795`; `apps/web/app/layout.tsx:108` |

Precision, latency, corpus sizes and deployed-version parity remain unknown.

**Constraints:** Bun/TypeSpec-generated clients; AI in shared services; existing Postgres/pgmq; semantic tokens; Signal web/Plum native; preserve committed native projects. Follow [design](../design-system/README.md), [functional specification](../functional-spec/README.md) and [release runbook](../runbooks/backend-and-testflight-release.md). Authorization scope is D-1/D-16/D-22.

## 4. Users and scenarios

Authenticated owners recall saves (FR-4,6,9), narrow consciously (FR-7,8), question article evidence (FR-11–13), resume versus enter afresh (FR-1,16), and repeat/offline lookup (FR-17,18). Native verification treats iOS and Android separately.

## 5. Functional requirements

All requirements are **Must**. Failure behavior lives in §8.6.

| ID | The system shall… |
|---|---|
| FR-1 | Start every fresh Search entry globally over the authenticated owner's library. |
| FR-2 | Offer one persistent global header Search entry, one search-only field on Search, explicit submission, and retrieval-only desktop quick launch. |
| FR-3 | Distinguish editable draft from committed intent in displayed results/answers. |
| FR-4 | Find every owned non-deleted save using available metadata, descriptions, summaries, notes and full stored article text. |
| FR-5 | Search acknowledged current writes without user reprocessing. |
| FR-6 | Rank eligible distinct saves with truthful literal/Related classification and evaluated admission. |
| FR-7 | Offer deliberate collection/topic, tag, read-state, saved-date and archive refinements. |
| FR-8 | Continue matches with loaded counts and explicit changed-corpus refresh. |
| FR-9 | Explain matches with field-labelled evidence and recognition/status metadata. |
| FR-10 | Provide separate Open save and Preview match actions. |
| FR-11 | Run explicit Ask for committed query/scope using original article passages only. |
| FR-12 | Attribute answers with numbered named sources and inspectable evidence. |
| FR-13 | Keep Ask editable, stoppable, retryable and terminally classified. |
| FR-14 | Distinguish complete, limited, empty and failed retrieval with direct recovery. |
| FR-15 | Fence private state/completions by owner, intent and attempt/run. |
| FR-16 | Restore deliberate current Search intent/place during reader return or refocus. |
| FR-17 | Keep bounded, owner-isolated local committed-query history with remove/clear. |
| FR-18 | Provide platform-specific offline Find while keeping Ask online. |
| FR-19 | Support accessible controls, activation, focus and announcements. |
| FR-20 | Adapt Search to desktop, touch web and full-height native navigation. |
| FR-21 | Enforce explicit query/page/time/rate/model-work bounds. |
| FR-22 | Protect private entry with usable authentication recovery. |

**Acceptance criteria**

- **FR-1:** Home/Library/collection fresh entry is idle with global defaults, including Archive, without passive context prefill.
- **FR-2:** URL submission looks up saves without capture. Desktop header click and Cmd/Ctrl-K share the global launcher; See all matches transfers its explicit query globally. On Search, the shortcut focuses the existing field. No Search entry in sidebar, page content or compact web navigation. Native Home/Library use one header Search action.
- **FR-3:** While normalized draft differs, disable new Ask with “Submit search first”; received labelled answers remain inspectable. Filter Apply uses the committed query, leaving an unsent query unsent. See §8.6 “New draft/committed intent” and “Blank/Clear”.
- **FR-4:** Pending, failed, archived and behind-login saves retain available-field Find coverage; a note match is not article evidence.
- **FR-5:** Create/edit/note merge/paste/processor acknowledgement is current on the next Find; worker conflicts follow §8.4 “Persistence and writer fences”.
- **FR-6:** Many chunks for one save cannot hide another eligible save. Nearest-neighbor rank alone cannot admit it.
- **FR-7:** Parent selection includes descendants; equal child names show full paths. Vocabulary is owner-wide/pageable, not derived from hits. Cancel commits nothing; Reset filters preserves query.
- **FR-8:** Shown count is not a total. Continuation follows §8.6 “Cursor malformed/wrong owner” and “One arm fails”; NFR-4 verifies unchanged-corpus completeness.
- **FR-9:** Exact excerpts name their field. An exact phrase selects a window containing that phrase; separated terms select a window explaining the substantive match within the excerpt bound. Rows retain title/domain/date/path, read/archive/processing/private-link status and known reading time; generated summaries stay labelled.
- **FR-10:** Open enters the existing reader normally without passage jump. Preview is independently reachable; launcher options contain no nested navigation.
- **FR-11:** Query/filter changes never auto-Ask. Owner-pasted article bodies qualify; notes/descriptions/briefs/metadata do not. Visible pages do not limit Ask retrieval.
- **FR-12:** Same-domain sources remain distinct by number/title/domain; claim markers resolve only within their run. Source revision failures follow §8.6.
- **FR-13:** Typing remains available. Retry creates a new run without replaying old prose; Stop/fragmented SSE/EOF follow §8.6 “Stream corruption/EOF/Stop/background”.
- **FR-14:** A failed arm with zero hits never receives exhaustive no-match copy. See §8.6 “One arm fails” and “New draft/committed intent”.
- **FR-15:** A→B during draft/sheet/token await/request/stream resets local private state synchronously; late display and cache writes are rejected.
- **FR-16:** Reader Back/refocus restores deliberate query/filters/loaded rows/place without keyboard or Ask restart. Explicit history replay is deliberate restoration, not context inheritance.
- **FR-17:** Replay promotes a record; retries/Ask do not. Retention and excluded data follow D-9 and §8.4 “History”.
- **FR-18:** Cache-empty is not full-library empty. Native filters exclude rows with unknown required metadata and disclose that omission; reconnect offers explicit Retry. Coverage follows D-10 and §8.4 “Offline Find”.
- **FR-19:** Named controls, ≥44px touch targets, phase announcements, keyboard/IME, both themes and text scaling remain usable.
- **FR-20:** Desktop has adjacent answer/results when roomy; touch retains reachable results. Native Back follows keyboard, sheet, route order.
- **FR-21:** Invalid/over-budget work follows §8.6 “Blank/Clear” and NFR-1–3, never silent truncation or automatic paid retry.
- **FR-22:** Unknown/lost auth prevents private flash; sign-in restoration remains owner-bound (§8.6).

**Audit dispositions:** required outcomes, not completed repairs.

| Findings | Required disposition → FR |
|---|---|
| C01; C02 | Owner fences →15; accessible async states →19 |
| R01; R02 | Archive/private Find →1,4,7; article-only Ask →11 |
| R03; R04 | Current/lifecycle indexing →4,5 |
| R05; R06 | Scope before caps/save dedup →6–8,12 |
| R07; R08 | Honest failures/admission →6,11,14 |
| R09; R10 | Full text/evidence/continuation →4,8,9 |
| R11; R12 | Bounds/cancellation/typed stream →13,21 |
| W01; W02; W03 | Retry/launcher/name →14,19,22 |
| W04; W05; W06 | Scoped Ask/terminal/named sources →11–13 |
| W07; W08; W09 | Stale/nested/automatic flows replaced →2,3,10,11,15 |
| W10; W11 | Complete vocabulary/hierarchy →7,9 |
| W12; W13; W14; W15 | Auth/one input/clear/shortcuts →1–3,16,19,22 |
| N01; N02; N03; N04 | Framing/EOF/run/Clear races →3,13,15 |
| N05; N06; N07 | Find separated/provenance/recovery →2,6,11–14 |
| N08 | Manual filters/global entry →1,7; suggestions/article/topic Ask deferred |
| N09; N10 | Recognition/Open/Preview/return →9,10,13,16–20; row lifecycle actions deferred |
| MW01; MW02; MW03; MW04; MW05; MW06 | Touch/destination/IME/keyboard/compact filters/separate targets →1–3,7,10,11,16,19,20 |

## 6. Non-functional requirements

Every number is a user-accepted target or build bound, not a measurement.

| ID | Requirement and target | Verification |
| --- | --- | --- |
| NFR-1 | Query ≤500 Unicode code points and ≤2,000 UTF-8 bytes. Default page 20, maximum 50. Serialized page ≤500,000 UTF-8 bytes. Request ≤64KiB, cursor ≤24KiB, SSE frame ≤128KiB, complete stream ≤1MiB. | Boundary/serialization tests, including escaping, long words and Unicode. |
| NFR-2 | API complete/degraded Find p95≤3s, semantic arm≤2s, request hard deadline3s. Ask first attributed prose p95≤8s, run≤60s, output≤1,024 tokens, context≤16,000 code points, ≤8 saves ×2 passages. | Linux API/DB and actual proxy/client timing, 50ms RTT/5Mbps, 10k saves/250k chunks per owner, ten concurrent owners. Larger observed owner corpus also tested. |
| NFR-3 | Find 60/minute and Ask 5/minute per owner per API instance. Client permits one active Ask. Cancellation reaches database/model transport within 1s in fixtures. | Existing limiter and held-transport proofs. Replica multiplication is disclosed; this is no global billing cap. |
| NFR-4 | Zero cross-owner/stale-intent admissions, evidence-version mismatches, duplicate/missing unchanged-corpus pages, and unclassified stream terminations. | Real provider/navigation/transport adversarial proofs. |
| NFR-5 | Held-out semantic Precision@5≥0.90, intended-save Recovery@5≥18/20 related-only queries, no-evidence Ask abstention ≥19/20, grounded cited claims≥0.95. | Frozen independent answer key and human grounding judgments under §8.2. |

## 7. UX design

**Flow:** global idle → submit Find → recognize/narrow/load more → Open or Preview → return. Explicit Ask uses the committed intent; numbered claim/source controls open exact evidence. Changed draft remains separate; new commits cancel the old answer.

| Screen / entry | Default | Loading | Empty | Error | Offline | Partial | Success / permission |
|---|---|---|---|---|---|---|---|
| S-1 desktop launcher / header or shortcut | Commands/recents | Preview | No preview hits | Retry/See all | Navigation only | Limited preview | Single-target hits / S-9 |
| S-2 desktop Search / destination | Idle/recents | Rows | No matches | Find Retry | Retained rows | Limited/page change | Continuation / S-9 |
| S-3 mobile web / destination | Idle/recents | Rows | No matches | Find Retry | Retained rows | Limited/page change | Active Search / S-9 |
| S-4 native / Home or Library | Idle/Back | Rows/cache | Matches/cache empty | Find/cache Retry | On this phone | Cached subset | Continuation / S-9 |
| S-5 Filters / control | Chosen values | Choices | No choices | Retry/Cancel | Cached choices | Missing metadata | Apply/Cancel / dismiss |
| S-6 Ask / explicit action | Hidden | Sources/stream/Stop | Abstention | Ask Retry | Historical received text | Incomplete | Numbered sources / remove |
| S-7 Preview / match or source | Exact excerpt | Evidence | No passage | Retry | Historical excerpt | Source changed | Open/Close / remove |
| S-8 reader / Open | Existing reader | Existing | Existing | Existing | Existing cache | Content limit | Normal open/return / owner rules |
| S-9 auth / entry or loss | Sign in | Bootstrap | N/A | Sign-in/purge Retry | Recovery | N/A | Authorized Search / signed out |

Product copy names the query/scope and warns about unsent drafts without internal “committed” labels.

| Surface | Interaction |
|---|---|
| Desktop | Literal-only launcher previews debounce 250ms; commands have no touch palette hints. Answers sit beside results when readable. |
| Mobile web | Introductory guidance appears only at idle. Global Search entry stays in the header; compact navigation has no Search item. Hardware Cmd/Ctrl-K opens/focuses Search. Answers sit above reachable results. |
| Native | Full-height route, no additional tab; answers above reachable results. Back/gestures follow FR-20. |
| Filters and results | Apply/Cancel, complete paths, no totals; serif result titles, plain metadata and separate Preview targets. Sheets contain and restore focus. |

**Decision copy:** global **“All your saves”**; true empty **“No matches in this scope”**; degraded **“Search is limited”**; failure **“Search is unavailable”**; native cache **“On this phone”** plus **“Only cached saves are searched. Results may be incomplete or out of date.”**; abstention **“Not enough original article evidence to answer.”** Other terminal/source/recovery copy follows §8.6 and the prototype.

**Accessibility:** retain full labels/excerpts, respect reduced motion and avoid token-by-token speech. Support 200% web text, iOS AX3 and Android 200%; keep controls clear of keyboard/safe areas.

**Components:** reuse web Button/Input/Command/Sheet, native Signal/TopBarAction/Sheet and reader routes. New Search row/answer/evidence compositions supply the accepted interactions. Use actual fonts/assets, canonical generated tokens and sentence-case controls.

**Prototype:** [standalone HTML](./2026-11-28-search-redesign/prototype.html), built with cosmic-design; SHA256 `d6d4a13496da422cff5c2854ce890c2a8d0cda2aed2ebaeedbd665a9d8312bbb`. Studio is the approved visual treatment (D-21); the header is the sole global Search entry (D-20). Source/frame DOM translation uses actual embedded fonts/assets and schema-derived synthetic states. All applicable S-1–S-9 states are reachable in both themes.

| Verification evidence | Boundary |
|---|---|
| Prior revisions: 704 states/109 interactions and 48/32 source-recovery/focus checks. Studio/header comparison: 161 interactions and 80 header/navigation/layout checks passed, with no page errors or external requests. | HTML interaction only; approval consolidation preserves the same engine/assets. |
| Earlier byte-identical isolated packaging passed; assets remain inline. Seven fixture identities and exact BODY quotes preserved; source two explicitly synthetic. | Does not prove API ranking, grounding, native transport, system gestures or assistive technology. |

## 8. Technical solution

### 8.1 Options considered

| ID | Approach | Verdict |
| --- | --- | --- |
| O-1 | PGroonga plus exact pgvector scoring over scoped, distinct saves; revision-bound continuation. | Choose. Inspectable completeness with existing services. |
| O-2 | Approximate vector scans with larger candidate limits. | Reject. Scoped recall and continuation remain unproved. |
| O-3 | External search service. | Reject. No evidence justifies another privacy/synchronization boundary. |

### 8.2 Architecture

| Module | Responsibility |
| --- | --- |
| `packages/apispec/search.tsp` | V2 boundaries and legacy event correction, generated through `bun run apispec`. |
| API Search routes | Authenticate, validate, rate-limit, translate errors, serialize bounded pages/SSE, propagate disconnect abort. |
| Shared Search service/repositories | Canonical scope, full eligible-set ranking, projection/evidence hydration, calibration and original-passage Ask. |
| Bookmark service/processor/repositories | Atomic current-data projection and source-generation fences, deterministic repair/backfill through existing pgmq. |
| Web Search/launcher/API adapter | One owner-bound lifecycle, URL intent, reader return, history and capability handling. |
| Native Search/hooks/API/cache adapter | Same domain lifecycle, bundled `expo/fetch`, metadata-only offline matching and navigation restoration. |

**Literal matching.** Apply owner, archive, descendant collection, tag, read and date predicates before ranking. Literal eligibility requires every whitespace-delimited query term as a substring somewhere in the searchable fields. Normalize NFC, collapse query whitespace and use locale-independent Unicode lowercase for comparison. Punctuation, quotes and URLs are literal. No operator grammar, stemming, accent removal or translation. Preserve source spelling and offset mappings. PGroonga accelerates matching; unsupported-token and dirty-projection cases use exact authoritative stored-field comparison rather than omit saves.

**Ranking.** Find fields are title, URL (sourceUrl and available metadata.originalUrl), tags, available OpenGraph description, private description, note, generated brief/summary and full canonical stored body. Semantic scoring uses current, model-compatible text chunks; rank distinct saves by best chunk before admission/limits.

| Stage | Rule |
|---|---|
| Literal | Saved date descending/UUID ascending, for indexed and authoritative fallback matches. |
| Semantic | Best current-chunk cosine similarity descending, then literal tie order. Apply Related threshold before assigning ranks; lower scores contribute nothing, including to literal rows. |
| Fusion | Existing RRF constant 60; final ties use saved date/UUID. Literal eligibility always retains `match=literal`. |

Fetch other passages only after selecting saves. No ANN candidate universe or full-article page payload. Report missing-current-embedding coverage separately from retrieval failures.

**Calibration**

| Element | Rule |
|---|---|
| Dataset | 120 labelled queries; seeded 60 development/60 held-out, each 20 answerable, 20 related-only, 20 no-evidence. Include scope exclusions, late-body, archive, pasted-body, metadata-only and unrelated-language cases. |
| Threshold candidates | Observed similarities plus endpoints. |
| Related selection | Lowest threshold attaining development semantic Precision@5≥0.90. |
| Ask selection | Lowest original-passage threshold attaining development abstention≥19/20 and grounded-claim proportion≥0.95. |
| Precision | Relevant emitted semantic hits / all emitted top-five semantic hits across evaluated queries; zero denominator fails. |
| Positive controls | Independently labelled intended save in top five for ≥18/20 related-only queries and answers for ≥18/20 answerable queries, in each split. |
| Frozen policy | Thresholds, embedding/RAG model IDs, normalization and corpus hash in `search-policy-v1`; held-out must meet the same targets. |

Failure keeps policy inactive with honest limited/unavailable capabilities and holds complete-feature activation. Literal Find bypasses Related threshold. Ask never bypasses its original-passage threshold or treats title matches as evidence.

**Ask grounding.** Retrieve from the full deliberate scope independently of displayed pages, admitting only extracted or owner-pasted original article body. Notes, private descriptions, metadata and generated summaries never enter model context. Non-article material remains Find-only. Select up to two exact ≤1,000-code-point passages per admitted save within NFR-2. Sources precede prose.

Prompt treats documents as untrusted data and requires each sentence to end with numbered `[n]` citations. Model abstention is exactly `[[ABSTAIN]]` before any prose, translated to terminal abstained without displaying the marker. Buffer sentences until citation numbers validate before emitting; unresolved/invalid output terminates as a grounding error. Structural validation does not prove semantic support; NFR-5 supplies that proof. If retrieval admits no sufficient original passage, call no answer model.

### 8.3 Changes by component

N/A: §8.2 owns the component changes.

### 8.4 Contracts and data

All Search/evidence responses are private/no-store. All external types originate in TypeSpec; adapters consume generated types. `UUID` is a validated UUID string, `Instant` RFC3339 UTC, `Revision` decimal bigint string. IDs/owner come from authentication, never submitted ownership.

**API schemas**

| Shape | Exact fields and rules |
| --- | --- |
| `SearchScopeV2` | `collectionId?:UUID`, `tag?:string`, `readStatus:all\|read\|unread`, `dateRange:any\|week\|month\|year`, `archive:all\|active\|archived`. Defaults all/any/all, absent collection/tag. Parent includes descendants; child includes that child. AND across dimensions. Tag is NFC/lowercase exact, ≤128 code points/512 bytes. |
| `SearchIntentV2` | `query:string`, `scope:SearchScopeV2`. Server returns `dateAnchor:Instant`; non-any ranges mean inclusive previous 7/30/365 ×24hours by `createdAt`, with upper bound anchor. UTC durations ignore client timezone/DST. |
| `SearchQueryRequestV2` | `intent:SearchIntentV2`, `limit?:int32`, `cursor?:string`, `mode:hybrid\|literal=hybrid`. Literal mode serves launcher without paid embeddings. |
| `SearchPageV2` | `version:2`, `requestId:UUID`, `intent`, `dateAnchor`, `ownerRevision:Revision`, `policyVersion:string`, `coverage`, `hits:SearchHitV2[]`, `returnedCount:int32`, `hasMore:boolean`, `nextCursor?:string`. No total. |
| `SearchCoverageV2` | `literal:ok\|failed`, `semantic:ok\|failed\|not_requested\|unavailable`, `unembeddedSaves:int32`, `status:complete\|limited`. Limited when an arm fails/is unavailable or hybrid has unembedded saves; otherwise complete. |
| `SearchHitV2` | `bookmarkId:UUID`, `title:string`, `sourceUrl:string`, `domain:string`, `savedAt:Instant`, `updatedAt:Instant`, `collectionPath:{id:UUID,name:string}[]`, `tags:string[]`, `isRead:boolean`, `isArchived:boolean`, `isPrivateLink:boolean`, `processingStatus:idle\|processing\|completed\|failed`, `readingTimeMinutes?:int32` (known positive metadata minutes), `match:literal\|related`, `evidence:SearchEvidenceV2`, `displayTruncated:string[]`. |
| `SearchEvidenceV2` | `field:title\|url\|tags\|description\|note\|private_description\|generated_summary\|article\|content`, `origin:metadata\|owner_text\|generated\|extracted_article\|pasted_article\|stored_content`, `text:string`, `ranges:{start:int32,end:int32}[]`, `sourceVersion?:UUID`, `evidenceToken:string`. Half-open code-point ranges address this excerpt, never reader paragraphs. Related evidence has no fabricated literal ranges. |
| `SearchFacetPageV2` | `kind:collections\|tags`, `ownerRevision`, `items:{id:string,label:string,path?:string[]}[]`, `hasMore`, `nextCursor?:string`. Owner-wide vocabulary includes Archive, ignores result pages/query, has no counts. Alphabetical order, default 100/max200. |
| `SearchCapabilitiesV2` | `version:2`, `find:ready\|limited\|unavailable`, `ask:ready\|unavailable`, `reason?:indexing\|calibration\|disabled\|dependency`, `policyVersion:string`, `indexVersion:1`, `limits:SearchLimitsV2`. Authenticated, no-store, cache in owner memory ≤60s. |
| `SearchLimitsV2` | Integer fields `queryCodePoints`, `queryBytes`, `defaultPageSize`, `maxPageSize`, `pageBytes`, `cursorBytes`, `askSeconds`, `askOutputTokens`, `askContextCodePoints`, `maxSources`, `maxPassagesPerSource`, with NFR-1/2 values. |
| `SearchEvidenceResponseV2` | `bookmarkId:UUID`, `title:string`, `domain:string`, `evidence:SearchEvidenceV2`. |
| `SearchErrorV2` | `code:string`, `requestId:UUID`, `retryable:boolean`, `retryAfterSeconds?:int32`; HTTP mapping in §8.6. |

**Endpoints and service boundaries**

| Endpoint | Request |
|---|---|
| `GET /search/v2/capabilities` | Authenticated capability lookup. |
| `POST /search/v2/query` | `SearchQueryRequestV2` |
| `GET /search/v2/facets?kind&limit&cursor` | Facet kind and pagination. |
| `POST /search/v2/evidence` | `{evidenceToken}` |
| `POST /search/v2/ask` | `SearchAskRequestV2={intent,runId:UUID,dateAnchor:Instant,ownerRevision:Revision}` |

Evidence returns current `bookmarkId,title,domain,evidence` only after revalidation. Ask requires the loaded intent's revision/anchor, including an intentionally limited page.

| Boundary | Signature |
|---|---|
| Query | `query(owner:UUID,intent:SearchIntentV2,options:{limit:int32,cursor?:string,mode:hybrid\|literal},signal:AbortSignal):Promise<SearchPageV2>` |
| Facets | `facets(owner:UUID,kind:collections\|tags,options:{limit:int32,cursor?:string},signal:AbortSignal):Promise<SearchFacetPageV2>` |
| Evidence | `resolveEvidence(owner:UUID,token:string,signal:AbortSignal):Promise<SearchEvidenceResponseV2>` |
| Ask | `ask(owner:UUID,request:SearchAskRequestV2,signal:AbortSignal):AsyncIterable<SearchAskEventV2>` |

Article evidence requires `sourceVersion` and article origin; other fields forbid article origin. `description` is stored OpenGraph metadata; `private_description` is owner-supplied private-link text. Both are Find-only. Identical duplicated private text prefers its owner-text field over generated/metadata origins. Unknown/non-article stored body uses `field:content,origin:stored_content`, never article evidence.

**Continuation and evidence tokens**

Evidence tokens bind owner, save, field, scope/anchor, bookmark revision, source version, excerpt offsets and 10 minute expiry.

Cursors expire 10 minutes after first page; AES-256-GCM authenticates/encrypts them with a key ID. Payload binds owner, normalized intent/mode, anchor, owner revision, index/policy/model IDs, attempted and successfully contributing arm sets, next rank position, page limit and expiry. Quantize the query embedding once to pgvector float32 precision and carry its 1,536 coordinates losslessly as Float32 bytes, avoiding recomputation. Configured model/dimension must match policy and the existing 1,536-dimension database boundary. No stored search session.

Use an unchanged repeatable-read snapshot per page, recheck revision before responding. Arm changes during continuation fail that page. Facet cursors bind owner/revision/kind/order/expiry. Token keys share across API replicas; retain old keys through TTL.

**Controls and readiness**

Runtime controls are `SEARCH_V2_ENABLED=false`, `SEARCH_ASK_V2_ENABLED=false`, `SEARCH_POLICY_ID=search-policy-v1`, `SEARCH_TOKEN_KEY_ID` and secret `SEARCH_TOKEN_KEYS`, a key-ID map of base64 32-byte keys. Validate at startup when enabled.

Policy model IDs must match configured embedding/RAG models; mismatch disables semantic/Ask readiness. Ask also requires Find and calibrated policy readiness. Capability readiness derives from controls, current owner indexing and dependencies, never a client flag.

`unembeddedSaves` counts scoped non-deleted saves with stored body but no validated current/model-compatible chunk. Unproven legacy vectors stay excluded; deterministic repair never invents model provenance or purchases re-embedding. Ready policy/literal arm with absent vectors yields limited Find; Ask is ready only when that owner has eligible trusted original passages, otherwise unavailable/indexing. All requested arms healthy and zero unembedded saves yields ready Find. Literal/dependency outage yields limited or unavailable according to §8.6. Enable only within a later authorized activation; candidate fixtures can enable locally.

**Display bounds.** Truncate title to 512 code points, URL to 2,000 bytes, tags to 10×128, path names to 128 and excerpt to 1,000. Mark truncated fields. Measure complete serialized bytes; shorten excerpts or return fewer rows, continuing after the last emitted save. Never drop an eligible save to fit the envelope.

**Ask stream**

`SearchAskEventV2` is discriminated JSON in SSE frames. Every frame carries `event`, `runId:UUID` and monotonic `sequence:int32`, starting 0.

| Event | Additional fields |
|---|---|
| `start` | `intent:SearchIntentV2,dateAnchor:Instant,ownerRevision:Revision,policyVersion:string,coverage:SearchCoverageV2` |
| `sources` | `sources:{number:int32,bookmarkId:UUID,title:string,domain:string,passages:SearchEvidenceV2[]}[]` |
| `delta` | `text:string` |
| `done` | `outcome:answered\|abstained`, `reason?:no_sources\|insufficient_evidence` |
| `error` | `code:string` |

Both terminals add `usedSourceNumbers:int32[]` for emitted citations and `outputTokens?:int32` only when usage is known. Answered requires at least one emitted cited sentence; empty completion or uncited buffered tail is `GROUNDING_FAILED`. A live writable connection receives exactly one terminal and no later frames; Stop/disconnect classifies locally from emitted markers. Source numbers are immutable within a run. Cited-source count uses emitted validated markers, reconciled with received terminal accounting. No v2 `results` event or list overwrite.

Stream errors: `RESULTS_CHANGED`, `STREAM_INVALID`, `GROUNDING_FAILED`, `ASK_TIMEOUT`, `ASK_OUTPUT_LIMIT`, `ASK_UNAVAILABLE`. HTTP errors also allow `AUTH_REQUIRED`, `INVALID_QUERY`, `INVALID_REQUEST`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`, `INVALID_CURSOR`, `CURSOR_EXPIRED`, `SEARCH_UNAVAILABLE`, `SEARCH_TIMEOUT`, `EVIDENCE_CHANGED`, `EVIDENCE_EXPIRED`, `RATE_LIMITED`, `CAPABILITY_UNAVAILABLE`.

Return private `text/event-stream` with buffering disabled. Flush sources immediately; await socket drain for backpressure.

Use incremental UTF-8 decoder with final flush and complete SSE blank-line framing across LF/CRLF, comments and multiline data. Reject malformed frames, unknown events, sequence gaps and EOF before terminal. Flush cannot invent a missing frame delimiter. Native explicitly imports `fetch` from bundled `expo/fetch`. Check cancellation around token acquisition and propagate AbortSignal through fetch, database and model work. Stop/unmount/background aborts. No auto-reconnect or background restart of paid Ask. Resume requires deliberate Retry/new runId.

**Persistence and writer fences**

Persistence adds `bookmarks.search_revision:bigint`, `enrichment_revision:bigint` and `search_document_version:int`; `scraped_url_contents.search_text:text`, `search_source_version:UUID`, `search_origin:extracted_article|pasted_article|non_article`, `active_chunk_generation:UUID?`; chunk `source_version:UUID`, `generation:UUID`; reuse existing `content_chunks.start_position/end_position:int32` for validated text-generation source offsets; text-chunk `embedding_model:string?`; and owner-keyed `search_owner_revisions(user_id,revision:bigint)`. DB mutation triggers increment owner revision for creation/deletion, read/tags/archive/metadata, body, embedding and collection hierarchy/name changes. Bookmark revision fingerprints source-preview metadata changes.

- Every acknowledged new-server create, note merge, owner edit, content replacement and worker completion rebuilds quick/rich projection from current fields in the same transaction. Normalize full body with shared HTML stripping, without prompt budgeting.
- DB triggers advance source UUID and clear active generation atomically on every body/origin insert, change or delete, including legacy writers and same-URL replacements. Byte-identical body/origin updates preserve identity; stored changes get a new identity even if normalization is equivalent. Canonical text belongs to that snapshot.
- Classify `metadata.extraction.provider=user_paste` as pasted article and validated article extraction as extracted article, reusing source-kind classification (`packages/shared/src/services/bookmark.processor.service.ts:722`). Unknown/non-article provenance stays non_article and Find-only; repair cannot infer historical model identity.
- Validated text generations use existing start/end positions as half-open code-point offsets into `search_text`; chunk content must equal that contiguous slice. Legacy text offsets remain unproven/excluded; image positions retain their semantics (`packages/shared/src/database/schema.ts:127`). Translate source positions into excerpt ranges; reconstructed/non-matching chunks are ineligible.

`enrichment_revision` advances on title/tag/summary/note/private-description metadata changes, including legacy writes. Workers capture expected source/enrichment revisions before paid work; finalize generated deltas under a row lock, never a stale row snapshot.

| Finalization result | Required behavior |
|---|---|
| `applied` | Apply generated deltas for the captured revisions. |
| `metadata_conflict` | Preserve current editable fields. Valid same-source chunks may publish; rebuild projection from current fields and complete processing only for that source. |
| `source_conflict` | Publish nothing; do not update current processing/projection state. |

Only a complete validated generation atomically becomes active. No automatic paid regeneration. Migration marks legacy projections dirty with version0, preserves legacy columns and excludes unproven chunk/model provenance. Triggers mark material writes dirty; validated finalization sets version1 last in the transaction without redirtying itself. Deterministic batched backfill/dirty repair reads stored text, version-checks before commit and is idempotent, with no paid global AI calls. Legacy writers invalidate projections through triggers; capabilities cannot claim complete indexing until repaired.

**History**

Store `search-history:v1:<owner>` in browser localStorage/native AsyncStorage as `{version:1,ownerId:UUID,records:[{intent:SearchIntentV2,committedAt:Instant}]}`. Deduplicate canonical intent, newest first; maximum 10, expiry 30 days. Replay recomputes relative dates with a new server anchor. Persist only committed queries, excluding drafts/answers/evidence/cursors. Discard corrupt/future-version records.

Serialize namespace reads/mutations. Remove/clear/purge synchronously advances a deletion generation: older dispatched writes finish before deletion; reject queued stale commits/replay promotions and late loads. Owner changes independently fence admission. Sign-out clears visible Search memory and purges that owner's namespace; otherwise retain until expiry/remove/clear, readable only after owner authentication. Storage failures leave Find/Ask usable without recents; failed deletion follows §8.6 “History deletion failure”.

**Offline Find**

Native reads existing cached Library IDs/owner-validated records, never downloads or indexes article bodies. Match literal title/URL/tags/brief/OpenGraph-description/private-description metadata; exclude notes/full body even if a rich cache record contains them. Preserve deliberate filters. Unknown cached hierarchy/date excludes that row from a constrained result with missing-metadata disclosure. Sort saved date descending/UUID ascending, paginate the entire matching cached set. Show `On this phone`, incomplete/stale coverage and cache timestamp. Web retains only last same-owner/same-intent memory rows. Reconnect offers Retry without automatic Ask.

**Navigation and ownership**

| Entry reason | Behavior |
|---|---|
| `fresh` | Global defaults, including external collection/Home/Library entry. |
| `refocus` | Preserve active intent. |
| `historyReplay`, `readerBack` | Restore deliberate scope. |

Direct `/search?q&collectionId&tag&readStatus&dateRange&archive` is fresh: accept explicit query only, ignore incoming filters. Internal scope commits update owner-associated route state; same-owner browser Back restores it. Capture owner before token await; recheck afterward and before network/cache/state writes. Owner generation changes synchronously clear draft, filter draft, rows, answer, preview, history view and route restoration. Explicit sign-in return accepts prefill only for its originating owner; otherwise initialize clean.

### 8.5 Key flows

N/A: ordering, ownership and terminal rules are defined at the §8.4 boundaries; no additional sequence is required.

### 8.6 Error handling and edge cases

| Condition | Behavior |
| --- | --- |
| Blank/Clear | Client cancels and enters idle, retaining deliberate filters. API400 `INVALID_QUERY`. Unknown enum/limit/query bound400 `INVALID_REQUEST`; request over bound413 `PAYLOAD_TOO_LARGE`. Client rejects oversized/malformed SSE as `STREAM_INVALID`; server bounds frames before writing headers/data. Output token limit terminates with `ASK_OUTPUT_LIMIT`, retaining attributed prose labelled incomplete. |
| Foreign/deleted collection or save |404 `NOT_FOUND`, no existence disclosure or unfiltered fallback. Removed history filter requires explicit reset. |
| Cursor malformed/wrong owner |400 `INVALID_CURSOR`. Expired410 `CURSOR_EXPIRED`. Revision/policy/index/key mismatch409 `RESULTS_CHANGED`; retain labelled older rows, offer Refresh from page 1. |
| One arm fails |200 limited with named arm failure, including zero hits. Retry restarts page 1. Both fail503 `SEARCH_UNAVAILABLE`. Deadline with no completed arm504 `SEARCH_TIMEOUT`. Later-page failure retains earlier rows and retries same cursor. |
| Ask revision changes |409 `RESULTS_CHANGED` before headers, or terminal error after start; retain incomplete attributed prose and require Refresh/new Ask. Recheck before sources, each sentence and terminal. |
| Evidence source/scope changes |409 `EVIDENCE_CHANGED` or410 `EVIDENCE_EXPIRED`: remove the rejected quote and offer Refresh results; never renew it by retrying the rejected token. Refresh closes preview/old answer and issues a new cursor-free Find for the same committed owner/intent, preserving unsent draft and scope. Use returned anchor/revision and fresh-hit evidenceToken; absent saves have no stale fallback. Current answers require an explicit new Ask/new run. Never substitute fresh Find evidence into old numbered citations. Transient Retry may reuse a valid token; offline retained quotes are historical. |
| History deletion failure | Keep owner-bound Retry and private content hidden. Quarantine pending-purge recents until deletion acknowledgement, including sign-in before Retry. A new explicit sign-in must erase prior-session history before admitting it; continuing-session auth bootstrap may restore history. Find/Ask remain usable without history. Copy: “Recent searches could not be erased from this device.” |
| Auth/rate/dependency |401 `AUTH_REQUIRED` clears private state, sign-in recovery.429 `RATE_LIMITED` with integer Retry-After.503 `CAPABILITY_UNAVAILABLE`/`ASK_UNAVAILABLE`; keep current scope, no legacy unfiltered Ask. |
| Stream corruption/EOF/Stop/background | Interrupted/error/stopped label, retain already attributed same-owner text, explicit Retry. Protocol failures use `STREAM_INVALID`; model citations `GROUNDING_FAILED`; deadline `ASK_TIMEOUT`. |
| New draft/committed intent | Launcher draft invalidates old actionable previews immediately. Full-route draft leaves committed results labelled with their query; commit cancels old attempts/prose. Same-query Retry gets a new attempt. |
| Missing v2/rollback | Only capability404 means unsupported version. Other failures remain failures. Show Search unavailable or native labelled cached literal mode; no silent legacy scope fallback. |

### 8.7 Security and privacy

Hydration and preview recheck authenticated ownership and current scope. Plain text only, escaped by clients. No article fetch, script execution or reader-anchor inference. Suppress raw queries/filter values in legacy bookmark query logs, HTTP/proxy URLs/bodies and analytics page-location/referrer payloads. Search URL routing must not send private intent to default page-view telemetry; test both initial load and route changes. Never hash queries as a telemetry substitute.

Existing public-slug navigation remains separate. Never persist raw Search payloads in service-worker/shared caches.

### 8.8 Observability

Use existing logs/forwarding, no analytics SDK. Events `search_completed`, `search_degraded`, `search_failed`, `search_page_requested`, `ask_started`, `ask_first_chunk`, `ask_terminal`, `search_index_rebuilt` carry request/run ID, platform, version, scope dimension names, arm statuses, timings, counts, terminal reason and token usage. Exclude queries, titles, URLs, excerpts, notes, filter values and raw owner IDs. Alert on any owner-admission/evidence-version invariant failure, or failure rate>5% over 100 requests/5minutes. Operational timing does not measure recalled-save success.

### 8.9 Rollout, migration and rollback

D-16 defines one complete feature PR to current `main`, squash, under later delivery authorization. Refresh live base/workflows/branch rules. Discovery found unprotected main and independent backend/web main-push deploys at remote `0d665a9`; preserve its advanced monitoring/log-forwarding changes. Mobile PR/accessibility checks run on PR creation/synchronize. Backend/image proofs are local candidate gates, independent of feature-branch deployment. Exact head/base/checks/reviews must satisfy then-current protection and the approved review protocol before authorized merge.

**Candidate gate before merge:** follow [the release runbook](../runbooks/backend-and-testflight-release.md) for fresh-checkout contract/client/full compiler builds, serial isolated backend DB tests, actual Linux API/worker images before migration and startup smoke. Run web lint/types/tests/build and native lint/types/Jest. Prove physical iOS/Android incremental/abort/EOF through the actual proxy, spoken accessibility and reader return. Label fixtures/simulator/signed artifacts separately; no borrowed beta exception. Candidate artifacts can supply these proofs without production release.

**Activation order**

1. Expand schema; deploy current API/worker writers and drain pre-change worker finalizers; complete stored-data backfill and calibrated policy; capabilities then report readiness.
2. Hold web publication until a same-SHA backend deploy/activation receipt proves schema/current writers, backfill, shared keys, identical policy/model/dimension, candidate quality/compatibility checks and enabled v2 capabilities. Web checks/build remain independent.
3. Publish the new web UI once (D-17), with no percentage ramp, parallel old/new experience or legacy Search fallback. A failed pre-cutover gate preserves the current deployment; later dependency failures follow §8.6.

**Native compatibility and rollback:** release owner confirms exact API/worker images, index readiness and v2 compatibility before later authorized native distribution. Retain legacy quick/hybrid/Ask endpoints until separately approved deprecation; correct TypeSpec's `results/sources/chunk/done/error` without breaking installed parsers. After new mobile ships, retain last-known-good v2-compatible server/schema/key/policy rollback. Disable Ask independently, preserve user data and prefer forward repair; never drop additive fields. D-16 grants no merge/deploy/TestFlight authority.

### 8.10 Test strategy

| Level | Proof |
| --- | --- |
| Contract/unit | Generated v2 and accurate legacy wire schemas, complete serialization limits, canonical literal/date rules, cursor/token and SSE framing. |
| Serial disposable DB integration | Full eligible-document ranking, late-body/metadata/archive inclusion, save dedup before limit, transactional current edits/source generations, delete/collection/embedding revision invalidation, no-paid backfill. |
| Provider/navigation/transport integration | Held acknowledgements, A→B during token await/sheets/streams/prefill, actual aborts, Clear/Retry/replay/reader Back and offline cache identity. |
| Platform/end-to-end | Four platforms, physical native/proxy stream proof, touch/keyboard/IME/Back, spoken accessibility, complete/limited/error/offline and stale preview behavior. |
| Evaluation/compatibility | NFR-5 and PM recall outcomes; old clients/new API, new clients/old API, mixed rollout, new/new, and v2-compatible rollback. |

## 9. Risks and dependencies

| Risk | Likelihood / impact | Mitigation / owner |
|---|---|---|
| Exact ranking capacity | Unknown / latency and completeness | O-1 capacity gate; backend owner, A-3 |
| Semantic grounding | Unknown / trust | Frozen policy/evaluation; PM/Architect, A-4 |
| Native/proxy streaming | Unknown / interrupted answers | Candidate physical/proxy proof; native owner, A-5 |
| Independent deployment/old clients | Known / compatibility | Additive boundaries and compatible rollback; release owner, A-6 |
| Private query telemetry | Source risk / disclosure | §8.7–8.8 including legacy logs/page-location; web/backend owners |

## 10. Decisions

| ID | Decision / alternative / basis | Decider |
|---|---|---|
| D-1 | Audit/redesign spec across four platforms; implementation excluded | User request |
| D-2 | Cosmic-mode/spec, Large ≤6,000 words and prototype/approval deliverables | User invocation; skill |
| D-3 | Source/probe/layout findings, not production prevalence | Verified evidence boundary |
| D-4 | Results before explicit Ask; automatic generation rejected for speed/intent | User |
| D-5 | Retain Signal/Plum typography/palettes; shared rebrand rejected | User |
| D-6 | Named numbered evidence; broader article/topic Ask deferred | User |
| D-7 | Fresh Sol6.1/high council/prose after Claude limit; vendor diversity lost | User override |
| D-8 | Broad Find/article-only Ask; notes are retrieval material, not article evidence | User |
| D-9 | Local ten/30-day committed intents; sync/drafts/answers excluded | User |
| D-10 | Native cached metadata/web retained lists; full offline index deferred | User |
| D-11 | Always-global fresh entry; inherited Library context rejected | User: “Search must be always global” |
| D-12 | One field/Open/Preview/normal reader/full-height native; deliberate return retained | User scope lock |
| D-13 | O-1 and evaluated policy; ANN overfetch/external vendor rejected for completeness | Council proposal for this revision |
| D-14 | Additive v2, revision-bound continuation and source tokens; stored sessions/reader anchors rejected | Council proposal for this revision |
| D-15 | Purge signing-out owner's local history; retaining sensitive queries rejected | User |
| D-16 | One complete squash PR to main under then-current rules; design approval grants no delivery authority | Council release proposal |
| D-17 | Hard web cutover after backend readiness; UI ramp/parallel old experience rejected | User: “Hard cut over” |
| D-18 | NFR/quality targets accepted as build/activation gates, not measured capabilities | User |
| D-20 | One persistent header Search entry; duplicate page/sidebar/compact navigation entries removed | User correction, 2026-12-04 |
| D-21 | Studio across all platforms; Index/Reading remain unselected studies | User approval, 2026-12-04 |
| D-22 | Implement the approved spec, with commits and PR through cosmic-mode Feature; merge/deploy/TestFlight remain outside this grant | User: "approved.. go ahead with $cosmic-mode and implement this" |

## 11. Assumptions and open questions

- **A-1:** Existing authenticated owners are the audience; global means their private library. Derived from task/repository context.
- **A-2:** English UI with Unicode literal matching; no new locale quality promise. Relevance/runtime baselines remain unmeasured. Synthetic fixture behavior is planning evidence only.

**Readiness:** Architect READY on r10 and the current prototype. Five source/artifact rehearsals covered recall/continuation, evidence changes, writer conflicts, owner/history/offline recovery and hard-cutover compatibility. No unresolved implementation decision. Runtime and release proof remains under A-3–6; user approved r13 and authorized implementation on 2026-12-04 (D-22).

**Deferred operational observations:** these chosen rules hold activation/release if proof fails; none authorizes an alternative implementation.

| ID | Rule / owner | Trigger | Failure action / source |
|---|---|---|---|
| A-3 | Exact O-1 extension/EXPLAIN and NFR-2 corpus proof / backend | Candidate before activation | Hold complete activation, present capacity evidence; council proposal |
| A-4 | Freeze/evaluate policy / PM, Architect | Candidate before activation | Keep Related/Ask inactive; evidence-backed revision required |
| A-5 | Bundled expo/fetch physical/proxy proof / native | Candidate before release | Hold native stream release; no automatic dependency switch |
| A-6 | Live images/signing/audience/rollback receipts / release owner | Later authorized release preflight | Hold unproven step; no inferred beta waiver/audience |

## 12. Glossary

**Fresh entry:** new Search navigation from another destination, without carried filters. **Committed intent:** submitted normalized query and deliberately chosen scope, distinct from draft. **Refocus/return:** resume the same owner-bound active Search. **Find:** literal/Related retrieval over available owned material. **Ask:** explicit original-article-backed answer. **Source version:** identity of canonical original text, unrelated to reader block positions. **Complete:** successfully evaluated requested retrieval coverage, not an inferred total. **On this phone:** bounded cached metadata coverage.
