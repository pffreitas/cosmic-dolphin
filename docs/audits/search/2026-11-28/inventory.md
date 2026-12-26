# Search: current state, issues and gaps

> Context: **historical** — Frozen Search audit at 775674e; historical source evidence, not runtime or execution authority.

**Outcome:** inspection complete; inventory ready for platform-specific design. **Next gate:** agree retrieval/Ask scope and platform flows, then validate authenticated and native runtime cases. **Owner:** root/user design discussion. **Blocker:** no signed-in audit session or verified current native search build; this limits proof, not the source inventory. No fixes or implementation plan are approved by this audit.

Audit date: 2026-11-28. Checkout: `feat/landing-page`, base/HEAD `775674e33316acd807d08ec41c21cea2be20a81e`. Local implementation was assessed; production-version parity is not established. Preexisting deleted agent files and untracked feature specs/prototypes were preserved. Only audit documents/evidence were added.

## Main finding

Search has two layers of problems: retrieval omits or misrepresents saves, and each client handles query intent, scope, state and recovery differently. A surface redesign alone would leave archived/failed/new saves, stale indexes, candidate truncation and hidden retrieval failures unresolved.

The highest-priority set is C01, R01/R03/R05/R06/R07, W01/W03/W04/W05/W06, N01–N04/N06, and MW01. Account exposure is a source-confirmed missing-safeguard risk, not a demonstrated leak. No P0 or claim of universal search failure is asserted.

## How it works today

| Surface | Entry and query | Retrieval / answer | Results and navigation |
| --- | --- | --- | --- |
| Native iOS/Android source | Home/Library Search opens a modal; autofocus; 300ms debounce. Keyboard Search enters Ask. | Quick: GET `/bookmarks/search`, quick_access, newest first, 10 saves. Search by meaning: POST `/search/ask`, hybrid retrieval+answer, 10 saves. | Quick BookmarkCard versus separate Ask cards; private bookmark ID opens detail; Ask must go back to edit. No native filter controls. |
| Desktop web | Persistent save/search omnibox; Cmd/Ctrl-K focuses it, second press opens palette. `/search` has its own field. | Palette: 250ms debounce, hybrid GET, 5 saves+local collections/followed people. Route: filtered GET 20 plus independent unfiltered Ask on every submitted query/filter. | Shared LibraryRow/Related/highlight vocabulary; route filters in URL; separate source/title/breadcrumb links. |
| Mobile web | Bottom Search scrolls/focuses omnibox; `/search` adds another input. Palette disabled below 768px. | Same route GET+Ask as desktop; always-visible read/collection/tag/date controls. | Desktop result rows/answer stacked below a 202–242px sticky form. Search action is never an active destination. |

Private-library search is the intended scope; Explore remains the destination for other people’s public saves. `is_private_link` means a saved URL behind login, not the normal private-by-default visibility flag.

## Evidence and confidence

- **Source:** traced current client, API, repository and processing paths against the current specs.
- **Browser:** hydrated current-checkout Chromium at 1280×800, 390×844, 320×667 and 768×1024. Signed out; configured API unreachable. This proves layouts, request initiation and failure recovery, not relevance, signed-in shell, mobile Safari or OS keyboards.
- **Probes:** exact native SSE parser with synthetic chunk boundaries; source-imported shared service with fake retrieval arms. No database, model or production writes.
- **Existing tests:** web 22/22, native 2/2, API search 10/10 passed. These cover helpers/static provenance or mocked happy-path hooks, not the identified end-to-end workflows. API suite imports the existing shared package artifact; the new backend probes imported source directly.
- **Native runtime:** available iOS installations did not match this checkout’s shell; Android was signed out. No current native search screen, physical touch, native fetch streaming, accessibility or theme compliance is claimed.

Priority: **P1** major reliability/trust/task or repository accessibility violation; **P2** usability/capability gap with a workaround. **Defect** contradicts a current contract or mishandles state; **Gap** is a limitation requiring a product decision; **Risk** identifies absent safeguards whose end-to-end outcome remains unverified. Counts describe grouped audit findings, not affected users or measured defect frequency.

## Inventory

**Inventory total:** 45 grouped findings: 25 defects, 19 gaps, 1 risk; 22 P1 and 23 P2. Verification targets and deferred capabilities are listed separately.

### All clients

**C01 · P1 · Risk — Search state lacks account ownership fences**

A→B while a query, modal, palette or request is active can retain A’s draft/results or admit stale callbacks. Native quick search reruns by user ID but does not synchronously clear rows; Ask has no owner reset. Web guards use query/open/abort, not owner. This establishes missing safeguards; actual cross-account exposure is unverified. Server queries remain authenticated and owner-scoped.

Evidence: Source. [apps/mobile/hooks/useSearch.ts:16](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useSearch.ts:16) · [apps/mobile/hooks/useAISearch.ts:18](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useAISearch.ts:18) · [apps/mobile/app/_layout.tsx:128](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/_layout.tsx:128) · [apps/web/components/search/search-view.tsx:64](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:64) · [apps/web/components/global-command-dialog.tsx:79](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:79) · [apps/web/components/header-omnibox.tsx:50](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:50)

**C02 · P2 · Gap — Async search status is not announced explicitly**

Loading, result availability/count, failure and answer completion lack search-specific live/status announcements or native focus handoff. Labels and button/radio roles exist. VoiceOver/TalkBack and browser screen-reader behavior still need testing; this is not a claim that the entire surface is inaccessible.

Evidence: Source. [apps/mobile/app/search.tsx:214](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:214) · [apps/mobile/app/search.tsx:331](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:331) · [apps/web/components/search/search-view.tsx:367](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:367) · [apps/web/components/search/search-view.tsx:396](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:396) · [apps/web/components/search/search-answer.tsx:65](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-answer.tsx:65)

### Shared retrieval

**R01 · P1 · Defect — Archived saves cannot be found through search**

The Library spec explicitly says archived saves remain searchable. Native quick route forces includeArchived=false; hybrid repositories default false and GET /search exposes no override. Ask inherits that exclusion.

Evidence: Source. [docs/functional-spec/04-library.md:113](/Users/paulo.freitas/ws/cosmic-dolphin/docs/functional-spec/04-library.md:113) · [apps/api/src/routes/bookmarks.ts:804](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/bookmarks.ts:804) · [packages/shared/src/repositories/bookmark.repository.ts:726](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:726) · [packages/shared/src/repositories/bookmark.repository.ts:753](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:753) · [packages/apispec/search.tsp:118](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:118)

**R02 · P1 · Gap — Private-link saves disappear from hybrid search and Ask**

Hybrid SQL explicitly excludes is_private_link, although those saves belong to the reader. Native quick search can find them through quick_access, while web and native Ask cannot. Private links have no extracted body; owner-only title/description retrieval policy needs an explicit decision rather than blanket disappearance.

Evidence: Source. [packages/shared/src/repositories/bookmark.repository.ts:734](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:734) · [packages/shared/src/repositories/bookmark.repository.ts:771](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:771) · [packages/shared/src/services/bookmark.service.ts:439](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.service.ts:439)

**R03 · P1 · Defect — Search indexes are stale after manual edits**

PATCH title/tags updates the displayed bookmark without recomputing quick_access or search_document. A renamed save can keep matching its old title and fail to match its new one until reprocessing. Tag filtering reads current tags, while literal retrieval uses the stale document.

Evidence: Source. [apps/api/src/routes/bookmarks.ts:1069](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/bookmarks.ts:1069) · [packages/shared/src/services/bookmark.service.ts:171](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.service.ts:171) · [packages/shared/src/services/bookmark.processor.service.ts:315](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.processor.service.ts:315)

**R04 · P1 · Gap — New and failed saves have uneven search coverage**

Create seeds quick_access with provisional title+URL; search_document is populated only after the non-private processing path reaches its final write. Pending or fetch-failed saves can be found in native quick search yet omitted from web literal search, and semantic retrieval requires embedded chunks. The index migration adds a nullable column without backfill; whether older production saves remain null is unverified.

Evidence: Source. [packages/shared/src/services/bookmark.service.ts:264](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.service.ts:264) · [packages/shared/src/services/bookmark.processor.service.ts:200](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.processor.service.ts:200) · [packages/shared/src/services/bookmark.processor.service.ts:315](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.processor.service.ts:315) · [supabase/migrations/20260303000003_add_search_document.sql:1](/Users/paulo.freitas/ws/cosmic-dolphin/supabase/migrations/20260303000003_add_search_document.sql:1)

**R05 · P1 · Defect — Filters can discard real matches before they are examined**

Filters apply after each retrieval arm’s candidate LIMIT. Overfetching six times is bounded, not exhaustive: a synthetic matching save at rank 121 with limit 20 and collection filter returned an empty list, even though the save matched. Large/narrow scopes can produce false emptiness.

Evidence: Probe + source. [packages/shared/src/services/search.service.ts:223](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:223) · [packages/shared/src/services/search.service.ts:414](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:414)

**R06 · P1 · Defect — Long documents can crowd other saves out of semantic candidates**

Vector SQL limits chunk rows before deduplicating bookmark IDs. Many high-ranked chunks from one article can occupy the whole candidate window, returning one save while excluding other relevant saves. Dedup also retains only the first chunk per save, limiting multi-passage context. Actual corpus frequency is unmeasured.

Evidence: Source. [packages/shared/src/repositories/bookmark.repository.ts:761](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:761) · [packages/shared/src/repositories/bookmark.repository.ts:790](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:790)

**R07 · P1 · Defect — Retrieval outages become successful empty searches**

Promise.allSettled converts failed arms to empty arrays and only logs. Both-arm failure was reproduced against source: hybridSearch resolved []. GET then returns success and Ask emits no answer, indistinguishable from no relevant saves. One-arm degradation is also invisible.

Evidence: Probe + source. [packages/shared/src/services/search.service.ts:244](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:244) · [apps/api/src/routes/search.ts:75](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/search.ts:75)

**R08 · P2 · Gap — There is no semantic relevance floor or abstention policy**

Vector retrieval always returns nearest chunks; fusion uses rank, ignoring similarity magnitude. A synthetic negative-similarity candidate was accepted as Related with a positive RRF score. Unknown/unrelated queries can still retrieve sources and trigger an answer; live relevance quality is unmeasured.

Evidence: Probe + source. [packages/shared/src/repositories/bookmark.repository.ts:769](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:769) · [packages/shared/src/services/search.service.ts:386](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:386) · [packages/shared/src/services/search.service.ts:203](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:203)

**R09 · P2 · Gap — Literal matches lack server-selected evidence and full-text coverage**

The literal document includes only the first 5,000 cleaned content characters, and fullTextSearch returns no matched passage. A match only in body/tags/URL can render with no visible title/summary highlight, while literal terms beyond the indexed prefix rely on semantic retrieval. Web copy promises the full text; notes are not in either normal-save index.

Evidence: Source. [packages/shared/src/services/bookmark.processor.service.ts:732](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/bookmark.processor.service.ts:732) · [packages/shared/src/repositories/bookmark.repository.ts:740](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/repositories/bookmark.repository.ts:740) · [packages/shared/src/services/search.service.ts:378](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:378) · [apps/web/components/search/search-data.ts:247](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-data.ts:247) · [apps/web/components/search/search-view.tsx:216](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:216)

**R10 · P2 · Gap — Result caps have no continuation or honest total**

Native quick and Ask stop at 10, full web route at 20, palette at 5. Hybrid contract has limit but no cursor/offset/hasMore/total; clients expose no continuation. Displayed counts describe only returned subsets, without explaining truncation. Older or lower-ranked matches become unreachable.

Evidence: Source. [apps/mobile/hooks/useSearch.ts:37](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useSearch.ts:37) · [packages/shared/src/services/search.service.ts:271](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:271) · [packages/apispec/search.tsp:123](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:123) · [apps/web/components/global-command-dialog.tsx:131](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:131) · [apps/web/components/search/search-view.tsx:396](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:396)

**R11 · P2 · Gap — Search has no explicit query, cost, or cancellation bounds**

Routes check only nonblank text, with no search-specific maximum query/limit validation or Ask rate policy. Global rate limiting is opt-in and these routes do not opt in. Literal responses wait for embedding/vector completion; client disconnect is not wired to generation abort. This is an implementation gap, not a measured latency/load incident.

Evidence: Source. [apps/api/src/routes/search.ts:58](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/search.ts:58) · [apps/api/src/routes/search.ts:84](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/search.ts:84) · [apps/api/src/plugins/rate-limit.ts:136](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/plugins/rate-limit.ts:136) · [packages/shared/src/services/search.service.ts:238](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:238) · [packages/shared/src/services/search.service.ts:288](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:288)

**R12 · P2 · Defect — The streaming contract omits the results event sent on the wire**

Server emits results before sources; clients consume it. TypeSpec documents sources as first and SearchAskEvent has no results property/discriminator. Generated types cannot describe the full actual stream, making future cross-client changes harder to validate. The valid existing guarantee is sources before prose.

Evidence: Source. [apps/api/src/routes/search.ts:125](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/search.ts:125) · [packages/shared/src/services/search.service.ts:272](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:272) · [packages/apispec/search.tsp:80](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:80) · [packages/apispec/search.tsp:94](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:94)

### Web shared

**W01 · P1 · Defect — Try again and identical-query submission do not rerun search**

Retry pushes the same URL; the effect depends on unchanged query/filter values. Both web agents observed one GET+one POST before Retry and exactly the same request count afterward. Changing query/filter or hard reload is the workaround.

Evidence: Browser + source. [apps/web/components/search/search-view.tsx:161](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:161) · [apps/web/components/search/search-view.tsx:379](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:379)

**W04 · P1 · Defect — Answer scope silently differs from active result filters**

GET respects collection/tag/read/date; parallel Ask uses only query over the entire eligible library. Answer has no scope disclosure. A filtered list can be empty while its answer cites excluded saves. This divergence is intentional in code comments, but remains an undisclosed product contract problem; desired scope is a design decision.

Evidence: Source. [apps/web/components/search/search-view.tsx:93](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:93) · [apps/web/components/search/search-view.tsx:130](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:130) · [packages/apispec/search.tsp:55](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:55)

**W05 · P1 · Defect — Failed or interrupted answers disappear or look complete**

Answer errors only log and clear the streaming flag. No-text answers vanish; partial prose with sources stays without an incomplete/error label or answer retry. EOF without done also resolves the transport and finally clears answering. Partial successful-stream scenario remains unexercised.

Evidence: Source. [apps/web/components/search/search-view.tsx:113](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:113) · [apps/web/components/search/search-answer.tsx:47](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-answer.tsx:47) · [apps/web/lib/api/search-client.ts:117](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/lib/api/search-client.ts:117)

**W06 · P1 · Defect — Citation labels discard article titles**

Typed source titles are retained in data then dropped when rendering ProvenanceRow. Sources are named only by domain, so different articles from the same host look identical. Links exist, but bookmarks are not named as the functional spec requires; no claim-to-source mapping exists.

Evidence: Source. [apps/web/components/search/search-data.ts:326](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-data.ts:326) · [apps/web/components/search/search-answer.tsx:55](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-answer.tsx:55)

**W09 · P2 · Gap — Ordinary searches and filter refinements automatically regenerate answers**

Each committed query/filter starts GET plus Ask, each doing its own hybrid retrieval. Changing filters regenerates the same whole-library answer. GET is not passed an AbortSignal. Retrieval intent, answer placement/opt-in, stop/retry and redundant work need explicit decisions; no measured performance figures.

Evidence: Source. [apps/web/components/search/search-view.tsx:98](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:98) · [apps/web/components/search/search-view.tsx:130](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:130) · [apps/web/lib/api/search-client.ts:57](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/lib/api/search-client.ts:57)

**W10 · P2 · Gap — Tag facets only reflect the currently returned subset**

Tag options derive from capped current results plus the active tag. They are disabled before results and can lose other choices after filtering. No global facets/counts distinguish unavailable choices from no matching saves.

Evidence: Source. [apps/web/components/search/search-view.tsx:193](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:193) · [apps/web/components/search/search-data.ts:289](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-data.ts:289)

**W11 · P2 · Gap — Collection selector loses parent context**

Options show bare collection.name despite a two-level tree. Duplicate child names under different parents are indistinguishable; selection and breadcrumb hierarchy need a consistent contract. Hybrid result enrichment also supplies only the directly filed collection.

Evidence: Source. [apps/web/components/search/search-view.tsx:201](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:201) · [apps/web/components/search/search-view.tsx:292](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:292) · [packages/shared/src/services/search.service.ts:330](/Users/paulo.freitas/ws/cosmic-dolphin/packages/shared/src/services/search.service.ts:330)

**W12 · P2 · Defect — Signed-out users are offered unusable private-library search**

Unauthenticated /search returns200 with private-library controls/promises; queries fail generically without sign-in recovery. Middleware only protects /protected. Palette is available too. No server private-data leak is asserted; the API was unreachable during this browser proof.

Evidence: Browser + source. [apps/web/utils/supabase/middleware.ts:43](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/utils/supabase/middleware.ts:43) · [apps/web/app/(private)/search/page.tsx:25](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/app/(private)/search/page.tsx:25) · [apps/web/components/search/search-view.tsx:149](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:149)

**W13 · P2 · Gap — Two independent search fields own different scope**

Header omnibox clears after submit and resets filters; route field retains submitted query and filters. On desktop Cmd/Ctrl-K from the route field goes to blank omnibox, then blank palette. Users must infer which field refines the current search.

Evidence: Source. [apps/web/components/header-omnibox.tsx:106](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:106) · [apps/web/components/search/search-view.tsx:243](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:243) · [apps/web/components/global-keyboard-shortcuts.tsx:43](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-keyboard-shortcuts.tsx:43)

**W14 · P2 · Defect — Blank submit leaves the old submitted search visible**

Clear route input and Enter: draft becomes blank, but URL and previous error/results remain. Reproduced on mobile web; submit returns early and has no clear/reset action. This is separate from native’s held-request clear race.

Evidence: Browser + source. [apps/web/components/search/search-view.tsx:186](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:186)

### Desktop web

**W02 · P1 · Defect — Palette failure is reported as no matches**

Failed GET empties items and logs; the palette then says Nothing saved matches. Reproduced with an unavailable transport. No error/retry/auth explanation distinguishes an outage from an empty result.

Evidence: Browser + source. [apps/web/components/global-command-dialog.tsx:140](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:140) · [apps/web/components/global-command-dialog.tsx:211](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:211)

**W03 · P1 · Defect — Palette input has an empty accessible name**

Dialog Title gets the label, but inner cmdk Command does not. Its input references an empty generated cmdk-label. Browser DOM confirmed the empty label; dialog naming does not name its combobox. WCAG 4.1.2 concern; screen-reader operation not tested.

Evidence: Browser DOM + source. [apps/web/components/ui/command.tsx:74](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/ui/command.tsx:74) · [apps/web/components/ui/command.tsx:99](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/ui/command.tsx:99)

**W07 · P2 · Defect — Old palette hits stay clickable under a new query**

Input updates immediately; request debounces 250ms and does not clear old items when fetching starts. Old rows are highlighted with the new raw query, which can send a fast user to the wrong save. Cleanup prevents some stale completions, not this visible window.

Evidence: Source. [apps/web/components/global-command-dialog.tsx:80](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:80) · [apps/web/components/global-command-dialog.tsx:128](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:128) · [apps/web/components/global-command-dialog.tsx:299](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:299)

**W08 · P1 · Defect — Palette options contain competing navigation links**

cmdk option onSelect navigates to bookmark, while its nested full SearchRow contains title/source/collection links. Installed cmdk wrapper click and root Enter activation compete with descendant links. Structural interaction/accessibility fault confirmed; exact final navigation and screen-reader behavior require real results.

Evidence: Source; runtime outcome pending. [apps/web/components/global-command-dialog.tsx:287](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:287) · [apps/web/components/bookmark/library-row.tsx:125](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/bookmark/library-row.tsx:125) · [apps/web/components/bookmark/library-row.tsx:201](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/bookmark/library-row.tsx:201)

**W15 · P2 · Defect — Shortcut labels are Mac-only despite Ctrl-K support**

Visible hints and keyboard badge always say Cmd-K. Windows/Linux users are not shown the implemented Ctrl-K binding. No broken keybinding is claimed.

Evidence: Source. [apps/web/components/header-omnibox.tsx:76](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:76) · [apps/web/components/header-omnibox.tsx:183](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:183) · [apps/web/components/global-keyboard-shortcuts.tsx:33](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-keyboard-shortcuts.tsx:33)

### Native mobile

**N01 · P1 · Defect — SSE events disappear across ordinary network reads**

currentEvent is recreated inside each reader.read iteration. When event line and data line arrive in different reads, results/chunks/done/error lose their event type. Exact production parser probe: whole frames emitted Chunk+Done; split event/data frames emitted zero callbacks. Server writes event and data separately. Physical runtime not reproduced.

Evidence: Parser probe + source. [apps/mobile/lib/api.ts:536](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:536) · [apps/api/src/routes/search.ts:105](/Users/paulo.freitas/ws/cosmic-dolphin/apps/api/src/routes/search.ts:105)

**N02 · P1 · Defect — EOF without done leaves Ask streaming indefinitely**

Transport breaks on EOF without terminal callback/decoder flush; hook stops only on done/error. Probe ending after a valid Partial chunk emitted no terminal callback. Missing/dropped done can leave permanent loading; native UI consequence is source-derived.

Evidence: Parser probe + source. [apps/mobile/lib/api.ts:532](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:532) · [apps/mobile/hooks/useAISearch.ts:62](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useAISearch.ts:62)

**N03 · P1 · Defect — Reset then restart can admit the previous Ask**

One shared cancellation boolean becomes true on reset and false on the next request. Late old results/chunks/done can then overwrite or append to the new run. No request identity, actual abort, or unmount cleanup. Held-stream end-to-end proof is still needed.

Evidence: Source. [apps/mobile/hooks/useAISearch.ts:25](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useAISearch.ts:25) · [apps/mobile/hooks/useAISearch.ts:37](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useAISearch.ts:37)

**N04 · P1 · Defect — Clearing query does not invalidate the running quick request**

Blank branch clears rows without incrementing request ID. Held earlier success still passes the equality guard and repopulates blank search. Query edits also retain old rows through debounce/fetch. Screen always appends quickResults.

Evidence: Source. [apps/mobile/hooks/useSearch.ts:24](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/hooks/useSearch.ts:24) · [apps/mobile/app/search.tsx:122](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:122)

**N05 · P1 · Gap — Search by meaning and keyboard Search invoke Ask**

Default quick search uses title/URL-oriented quick_access, newest first. Search by meaning and keyboard Search POST /search/ask, adding answer generation. Native never calls hybrid GET /search. Retrieval-only semantic intent is unavailable; unification is deferred in the shipped mobile backlog.

Evidence: Source. [apps/mobile/app/search.tsx:59](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:59) · [apps/mobile/app/search.tsx:104](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:104) · [apps/mobile/app/search.tsx:318](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:318) · [apps/mobile/lib/api.ts:327](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:327)

**N06 · P1 · Defect — Existing structured answer provenance is ignored**

Native callbacks/parser omit sources; Answer card accepts only text/loading and cannot guarantee named, tappable answer sources. Candidate result cards are not explicit answer provenance. Prose title citations are probabilistic; markdown links open externally. Numbered paragraph citations are future work, but dropping the existing sources frame is current drift.

Evidence: Source. [apps/mobile/lib/api.ts:498](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:498) · [apps/mobile/lib/api.ts:550](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:550) · [apps/mobile/components/AIResponseCard.tsx:10](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/components/AIResponseCard.tsx:10) · [apps/mobile/components/AIResponseCard.tsx:105](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/components/AIResponseCard.tsx:105)

**N07 · P2 · Defect — Ask failure also says no results; neither mode offers retry**

Ask empty condition does not exclude error, so failure can show No results found/save more plus Something went wrong. Quick and Ask errors have no direct retry; user returns to quick view and submits again. Non-2xx Ask collapses server reasons to status.

Evidence: Source. [apps/mobile/app/search.tsx:230](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:230) · [apps/mobile/app/search.tsx:262](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:262) · [apps/mobile/app/search.tsx:337](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:337) · [apps/mobile/lib/api.ts:518](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/lib/api.ts:518)

**N08 · P2 · Gap — No native narrowing or contextual search**

No collection/tag/read/date filters, despite existing hybrid contract. Library entry carries no selected context. Ask-this-article/topic and suggested questions are explicitly deferred backlog features, not Save release regressions.

Evidence: Source. [apps/mobile/app/search.tsx:304](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:304) · [apps/mobile/app/(tabs)/library.tsx:93](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/(tabs)/library.tsx:93) · [packages/apispec/search.tsp:127](/Users/paulo.freitas/ws/cosmic-dolphin/packages/apispec/search.tsp:127) · [docs/specs/mobile-reading-app/BACKLOG.md:12](/Users/paulo.freitas/ws/cosmic-dolphin/docs/specs/mobile-reading-app/BACKLOG.md:12)

**N09 · P2 · Gap — Result cards do not explain matches or preserve reading context**

Quick uses generic BookmarkCard without query highlights; Ask ignores match/Related and blindly clips first chunk at 200 characters. Ask cards omit collection/read/reading-time/processing context that quick cards can show. Search results force opening detail to inspect or act on the save.

Evidence: Source. [apps/mobile/app/search.tsx:117](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:117) · [apps/mobile/components/SearchResultCard.tsx:25](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/components/SearchResultCard.tsx:25) · [apps/mobile/components/SearchResultCard.tsx:38](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/components/SearchResultCard.tsx:38)

**N10 · P2 · Gap — Ask requires backtracking to edit or dismiss**

Ask replaces editable input with a one-line label. Revise requires going back and resetting answer; no explicit Close/Stop in Ask. Reopening modal has no query/history restoration. Custom Back and system modal dismissal differ; gesture behavior remains unverified.

Evidence: Source. [apps/mobile/app/search.tsx:66](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:66) · [apps/mobile/app/search.tsx:175](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:175) · [apps/mobile/app/search.tsx:187](/Users/paulo.freitas/ws/cosmic-dolphin/apps/mobile/app/search.tsx:187)

### Mobile web

**MW01 · P1 · Defect — Refinement controls remain below the 44px touch rule**

Read segments and select triggers measure 32px high; date choices about 31–32px; Clear filters 32px and Retry 36px. Header omnibox 36px by source. Repository requires 44px touch targets; existing tests cover bottom nav only. This is not automatically a WCAG 24px minimum violation.

Evidence: Browser geometry + source. [apps/web/components/search/search-view.tsx:278](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:278) · [apps/web/components/search/search-view.tsx:330](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:330) · [apps/web/components/ui/segmented.tsx:169](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/ui/segmented.tsx:169) · [apps/web/components/header-omnibox.tsx:129](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:129)

**MW02 · P2 · Gap — Bottom Search is an action with no current destination**

Tab scrolls to top and focuses blank omnibox rather than opening/re-focusing the current /search query; never marks Search active. Submitting there resets filters. This is documented current behavior and a navigation-design gap, not an accidental implementation deviation.

Evidence: Source. [apps/web/components/mobile/bottom-nav.tsx:62](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/mobile/bottom-nav.tsx:62) · [apps/web/components/mobile/bottom-nav.tsx:76](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/mobile/bottom-nav.tsx:76) · [apps/web/components/header-omnibox.tsx:106](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:106)

**MW03 · P2 · Gap — Results input lacks mobile submit/clear affordances**

Measured type=text, no inputMode or enterKeyHint,15px text, autofocus. No on-screen submit or query-clear control; keyboard is the only submit path. Header has keyboard metadata, creating inconsistent behavior. Real Safari zoom/OS keyboard behavior is unverified, not an observed bug.

Evidence: Browser DOM + source. [apps/web/components/search/search-view.tsx:243](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:243) · [apps/web/components/header-omnibox.tsx:145](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:145)

**MW04 · P2 · Defect — Narrow-screen hints point to a disabled palette**

Hint still says Cmd-K again for everything else, but shortcut and palette are disabled below 768px. Width also excludes hardware-keyboard users; mobile search has no equivalent collection/people palette surface.

Evidence: Source. [apps/web/components/header-omnibox.tsx:76](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/header-omnibox.tsx:76) · [apps/web/components/global-keyboard-shortcuts.tsx:29](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-keyboard-shortcuts.tsx:29) · [apps/web/components/global-command-dialog.tsx:209](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/global-command-dialog.tsx:209)

**MW05 · P2 · Gap — Sticky controls take 202–242px before answers/results**

At 320/390px, default query+filters occupy 202px; long active tag increases to 242px. Entire block stays sticky beneath 56px header, with bottom nav and automatic answer competing for remaining space. This is measured density, not observed keyboard occlusion.

Evidence: Browser geometry + source. [apps/web/components/search/search-view.tsx:227](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:227) · [apps/web/components/search/search-view.tsx:253](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:253) · [apps/web/components/search/search-view.tsx:371](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/search/search-view.tsx:371)

**MW06 · P2 · Gap — Results and source links keep desktop interaction geometry**

Article/summary/thumbnail are not whole-row links; one-line title, breadcrumbs and domain citations have no 44px touch minimum. A tap on preview text does not open the result. Actual result geometry/physical touch awaits authenticated proof; do not infer every inline link fails WCAG.

Evidence: Source. [apps/web/components/bookmark/library-row.tsx:180](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/bookmark/library-row.tsx:180) · [apps/web/components/bookmark/library-row.tsx:201](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/bookmark/library-row.tsx:201) · [apps/web/components/provenance-row.tsx:110](/Users/paulo.freitas/ws/cosmic-dolphin/apps/web/components/provenance-row.tsx:110)

## Deferred capabilities and design questions

These are inputs for the next design phase, not instructions to implement them now.

| Decision | Current gap / constraint |
| --- | --- |
| Find a save versus Ask | Native forces semantic retrieval through Ask; web generates answers automatically. Decide intent and activation separately for each platform. |
| Scope and coverage | Decide archive, behind-login URLs, processing/failed saves, notes, and full-content retrieval; make result and answer scope explicit. |
| Narrowing | Native has no filters; web facets are limited; source/domain/format/reading-time narrowing and relevance controls are absent. Select useful platform-specific controls. |
| Provenance | Existing named source links must work first. Numbered/claim/paragraph citations, article/topic Ask are mobile backlog item 2 and require contract work; not shipped Save requirements. |
| Return and resume | No recent queries/suggestions/saved-query surface. Native modal reopening loses query; web URLs preserve committed state, but reader return, scroll and draft restoration need proof. |
| Offline | All search hooks use network; native cache warming does not implement local search. Decide whether to search downloaded/loaded saves and disclose coverage, or provide explicit online recovery. Wider downloads are backlog item 4. |
| Completeness and relevance | No continuation/known total, evaluated relevance corpus, typo/synonym/prefix/multilingual acceptance baseline, or abstention threshold. Existing PGroonga support must be evaluated before claiming language failures. |
| Actions and reading | Native Ask cards omit reading/processing context; no matched-passage jump. Decide what result-level actions and evidence help retrieval without importing the whole Library interaction model. |
| Cost and failure | Decide answer Stop/retry, partial answer labels, degraded retrieval, query limits and per-user Ask budget. |

The shipped Save + Today’s 5 spec explicitly leaves search unchanged; unified Ask/numbered citations remain in its backlog. Untracked headline-home/unified-timeline specs in this checkout are not evidence that new search behavior shipped.

## What works and should be preserved

- Owner-scoped authenticated API retrieval and private-ID navigation for this private-library surface.
- Web URL round-trip for query+filters; allowlisted filter values and clear-filter recovery.
- Shared web row vocabulary, serif titles/sans controls, visible focus, Related labels and safe text highlighting; matched vector snippets are centered around terms.
- Server sources-before-prose/no-sources-no-generation rule; web answer requires sources and links every source without a hidden tail. Titles and claim mapping still need correction.
- Native quick FlatList/stable keys/debounce and nonempty-request ID guards; per-owner cache warming; labeled input/back/close/clear and Reduce Motion navigation.
- Browser checks found no horizontal overflow at 320/390/768, including a long active tag. Page input is 48px high; bottom nav has 44px targets. Native TopBarAction’s 44px visual size includes 8px hitSlop, so no Android target defect is inferred from 44px alone.

## Verification needed before accepting the solution

1. Establish a current signed-in build and version parity for native iOS, Android and web. Exercise actual native fetch/SSE support; do not assume browser `getReader()` proves React Native support.
2. Run A→B while query/modal/palette/request/stream is active; hold old completions. Check draft, visible rows, answer, cached collections/people and cache writes.
3. Hold quick response, Clear, then release; reset Ask, start another, then release old frames. Exercise fragmented SSE, dropped done, final-line EOF,401/500/offline, and partial prose.
4. Verify Retry/same-query refresh, filter/list/answer agreement, empty versus failed/degraded states, open result/source/collection, and reader→Back query/scroll restoration.
5. Use a disposable representative corpus for archive/private-link/new/failed/renamed/retagged saves, many chunks per document, narrow scopes, more than caps, irrelevant/typo/multilingual queries. No truncating DB suite was run in this audit.
6. Physical Safari/Chrome keyboard and touch; VoiceOver/TalkBack,200% text/Dynamic Type, light/dark contrast, landscape/iPad, safe areas and system Back. Emulated viewport proof covers layout only.

No numeric whole-app health/WCAG/performance score is assigned because the authenticated, physical and theme dimensions are unverified.

## Evidence records

Full platform notes retain detailed reproduction and proof boundaries:

- [Desktop audit](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/desktop.md)
- [Mobile web audit](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/mobile-web.md)
- [Native audit](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/native.md)
- [Machine-readable inventory](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/findings.json)
- [Backend source probe](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/backend-probe.ts)

Selected current-checkout screenshots (signed-out browser evidence):

- [Desktop failed-query state](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/desktop-failure.png)
- [Palette outage shown as no matches](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/desktop-palette-false-empty.png)
- [Mobile web390px idle](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/mobile-web-390-idle.png)
- [Mobile web320px date controls](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/mobile-web-320-date.png)
- [Mobile web320px long tag](/Users/paulo.freitas/ws/cosmic-dolphin/docs/audits/search/2026-11-28/evidence/mobile-web-320-long-tag.png)

## Execution record

Three user-requested platform agents audited independently; root inspected shared retrieval and deduplicated findings. Existing web server 3058 had stale/missing assets and was preserved; root created a task-owned audit server on 3069, then stopped only that server. No shared build output was deleted. Platform agents closed only their own browser/device panel sessions; no device shutdown, login changes, installs, rebuilds, production writes or destructive database fixtures. Existing uncommitted work was preserved. No application code changed.
