# Desktop web search audit — 2026-11-28

> Context: **historical** — Frozen Search audit at 775674e; historical source evidence, not runtime or execution authority.

Outcome: Current implementation inspected; issue inventory ready for solution design. No app code, environment, data, or existing processes changed. Owner: desktop_search_audit. Next gate: root consolidates with native, mobile-web, and backend evidence.

Baseline: /Users/paulo.freitas/ws/cosmic-dolphin, feat/landing-page, 775674e33316acd807d08ec41c21cea2be20a81e. Existing unrelated dirty work preserved.

## Current flow

- Signed-in app sidebar exposes Search; persistent top-bar omnibox saves URL-shaped inputs, otherwise Enter pushes /search?q= and clears/blur the omnibox. Meta/Ctrl-K focuses omnibox; pressing again opens palette seeded with its text.
- /search has another autofocus query field, read-status radios, collection/tag/date selects. Enter submits; all committed filters live in URL. An empty query shows instructional empty state. Every submitted query and filter change starts GET hybrid search plus an independent unfiltered POST answer stream.
- Results are shared SearchRow/LibraryRow components: source provenance, serif title, summary or matched passage, collection breadcrumb, tags/read metadata, Related label on semantic-only hits. Open bookmark uses private detail ID.
- Desktop palette debounces 250ms, requests five hybrid results, locally filters own collections and followed people; fixed Actions → Your saves → Collections → People order. It uses cmdk/Radix focus and selection primitives. It does not show an AI answer.

## Evidence

Source: AGENTS.md, PRODUCT.md, functional-spec/04-library.md, design-system/pages/components/patterns, current checkout components/API transport.

Focused existing tests: `cd apps/web && bun run test -- components/search/__tests__/search-data.test.ts components/search/__tests__/search-answer.test.tsx`: 2 files / 22 tests pass. They cover pure conversion/highlighting/query URL logic and static answer links; they do not exercise SearchView retry, requests, account switching, or palette interactions.

Browser: T3 preview, Chromium, 1280×800; isolated current-checkout server port3069 coordinated by root. Signed-out session only. Source/hydration successfully loaded. No production data writes or authenticated fixtures. Existing port3058 initially had stale CSS404/JS500 assets: environment limitation, excluded as product issue.

Real browser reproduction: on /search, type `search audit unavailable`, Enter. One GET /api/v1/search and one POST /api/v1/search/ask fail; screen shows generic search failure. Click Try again: same URL/error; resource count remains exactly one GET and one POST, so there was no retried request. Open palette via Meta-K, type same query: failed GET is represented by `Nothing saved matches...`.

Screenshots:
- Valid idle signed-out route: /Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i458x-f87ad2a1.png
- Generic failure route: /Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i4d3p-c0f1f4cf.png
- Palette false-empty after failed request: /Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i5rva-036010c8.png

## Confirmed issues and gaps

Severity: P1 major task/trust/accessibility defect; P2 usability/performance gap with workaround. No P0 asserted. Source-confirmed means the implementation proves the missing behavior or structural fault; specific runtime outcomes requiring an authenticated result set are separately marked unverified.

1. **P1 — Try again does not retry, and re-submitting the same query cannot refresh.** `apps/web/components/search/search-view.tsx:161`, `:179`, `:379`. Retry pushes the identical view URL; search effect depends only on q/collection/tag/read/date. Browser-confirmed zero additional search requests after Retry. Hard reload or change query/filter is required.

2. **P1 — Failed palette search lies as an empty library match.** `apps/web/components/global-command-dialog.tsx:140`, `:211`, `:371`; `apps/web/lib/api/search-client.ts:55`. Catch empties items and logs; same empty sentence used for real no matches. Browser-confirmed on unavailable search transport. No Retry/reconnection/auth explanation in palette.

3. **P1 — Search palette input has no accessible name.** `apps/web/components/ui/command.tsx:50`, `:74`, `:77`, `:99`. `label` is passed only to dialog Title; inner Command receives no label, so cmdk emits empty hidden label referenced by input aria-labelledby. Browser DOM confirms `[cmdk-label].textContent === ''`, input points to it; accessibility snapshot says simply combobox. Dialog title is valid; field name is missing (WCAG 4.1.2).

4. **P1 — Answer ignores active filters without explaining its scope.** `apps/web/components/search/search-view.tsx:93`, `:98`, `:130`, `:371`. Every filtered results request uses an independently whole-library answer; only results count says in this filter, callout simply says Answer. A selected collection/read/date/tag can have no rows while answer cites saves excluded by it. Source-confirmed scope mismatch; concrete successful data scenario not browser-exercised.

5. **P1 — Interrupted/failed answers disappear or leave partial prose as completed.** `apps/web/components/search/search-view.tsx:113`, `:122`, `:125`; `apps/web/components/search/search-answer.tsx:45`, `:47`. Failure only logged, answering=false; sources+partial text then render normally without an incomplete flag or retry. Empty answer vanishes. Source-confirmed. Browser showed swallowed answer failure alongside list failure; partial successful-stream case not run.

6. **P1 — Citation UI drops bookmark titles and cannot distinguish same-domain sources.** `apps/web/components/search/search-data.ts:326`, `apps/web/components/search/search-answer.tsx:55`, `apps/web/components/provenance-row.tsx:100`. API source title retained in model then discarded when mapping to ProvenanceRow. Links visibly and accessibly named only by domain. Two distinct articles from same host appear as identical source links; no title or claim-specific mapping. Existing tests check domains/hrefs, not titles, so pass despite functional spec saying bookmarks are named. Source-confirmed.

7. **P1 verification risk — Search-owned state is not fenced/reset by account owner.** `apps/web/components/global-command-dialog.tsx:79`, `:94`, `:117`, `:157`; `apps/web/components/providers/command-dialog-provider.tsx:42`; `apps/web/components/header-omnibox.tsx:50`; `apps/web/components/search/search-view.tsx:64`, `:161`; `apps/web/lib/api/search-client.ts:21`. Palette cached collections/people persist across closes and globals live in root layout; requests/callback guards key only on open/query/abort, never user. External/session A→B change while same view/palette open does not rerun/reset private fields or pending results. Source confirms missing owner boundary. Actual A→B exposure not reproduced; do not report server data leakage as proven.

8. **P1/P2 — Full LibraryRow reused inside cmdk option creates conflicting nested interactions.** `apps/web/components/global-command-dialog.tsx:287`, `:291`, `:299`; `apps/web/components/bookmark/library-row.tsx:125`, `:201`; `apps/web/components/bookmark/library/row-data.ts:76`; `apps/web/components/ui/command.tsx:180`. Result option onSelect always pushes bookmark while descendants include title/source/breadcrumb links with their own href. Installed cmdk binds wrapper onClick and root Enter dispatches selected item. A breadcrumb click/Enter can run both collection navigation and bookmark navigation; native tab/link interaction differs from option active-descendant interaction. Structural source-confirmed defect; final navigation outcome and screen-reader behavior need authenticated fixture/browser proof.

9. **P2 — Stale palette hits remain clickable under a new query.** `apps/web/components/global-command-dialog.tsx:79`, `:120`, `:128`, `:134`, `:299`. Raw input changes immediately, requests debounce250ms, previous items are never cleared at start. Old result rows are shown/highlighted with new raw query while request in flight; can open wrong save. Cancelled closure fences obsolete completions after effect cleanup, but does not prevent this window. Source-confirmed.

10. **P2 — Every query and filter change invokes answer generation and repeats retrieval.** `apps/web/components/search/search-view.tsx:98`, `:130`, `:177`. Retrieval-only keywords incur LLM request automatically; changing a filter restarts whole-library answer even though answer scope is unchanged. GET and POST each do hybrid retrieval (root audits service). Search vs question intent, answer opt-in, generation cancellation/cost and placement are unresolved product design decisions.

11. **P2 — Aborting navigation suppresses GET completion but does not abort GET transport.** `apps/web/components/search/search-view.tsx:130`, `:138`, `:176`; `apps/web/lib/api/search-client.ts:57`. Signal goes only to POST; hybrid GET has no request signal. Fast refinements/navigation keep expensive obsolete requests running. Source-confirmed; no measured latency/cost claim.

12. **P2 — Tag filter can only discover tags in the current returned subset.** `apps/web/components/search/search-view.tsx:193`, `:308`; `apps/web/components/search/search-data.ts:288`. No query/empty result disables tags; selecting a tag loses alternative choices outside currently filtered results. Backend truncation further limits facet discovery. Source-confirmed UI gap, not a proven relevant-item omission on its own.

13. **P2 — Collection filter discards hierarchy and ambiguates duplicate names.** `apps/web/components/search/search-view.tsx:201`, `:292`. Select labels show `collection.name` only, despite two-level collection tree and result breadcrumbs. Same child name in different parents is indistinguishable. Source-confirmed; actual duplicate collection data not used.

14. **P2 — Private-library Search route/palette are presented to signed-out users.** `apps/web/utils/supabase/middleware.ts` protects only /protected; `apps/web/app/(private)/search/page.tsx:25` has no auth redirect. Browser /search200 shows Ask over own library and accepts query; unavailable/auth transport failure yields generic failure, no sign-in recovery. Global palette mounted unconditionally (`app/layout.tsx`) exposes private-library commands signed out. API still authenticates; no private data leak asserted.

15. **P2 — No accessible announcement of request/result/answer state.** `apps/web/components/search/search-view.tsx:232`, `:367`, `:386`, `:396`; `apps/web/components/search/search-answer.tsx:65`. Loading icons hidden, skeletons structural only; result count/error has no role=status/live region and results list no aria-busy. Field retains focus while async text changes elsewhere. Source-confirmed missing state semantics; screen-reader announcement behavior not physically tested. Separate from global Next alert/live region, which does not represent search status.

16. **P2 — Two independent search fields with different behavior/context.** `apps/web/components/shell/app-shell.tsx:126`, `apps/web/components/header-omnibox.tsx:106`, `apps/web/components/search/search-view.tsx:243`. Top omnibox is blank after submit and searches full library resetting filters; route field contains q and preserves filters. Meta-K from route field moves to blank omnibox, second chord opens blank palette rather than using current route query. User must know which field owns scope. Source-confirmed; signed-in layout not exercised.

17. **P2 — Clearing the route field then Enter cannot clear results.** `apps/web/components/search/search-view.tsx:186`. Blank submit returns early; no visible clear-query button/Escape handling in route field. URL query and old results remain with an empty visible draft until new navigation. Source-confirmed.

18. **P2 — Desktop shortcut copy always prints Mac chord.** `apps/web/components/header-omnibox.tsx:76`, `:183`; `apps/web/components/global-keyboard-shortcuts.tsx:33`. Ctrl-K is implemented but visible hint/Kbd always says Cmd-K. Windows/Linux shortcut discoverability gap. Not a broken key binding.

## Broader design gaps (not promised bugs)

- No explicit distinction/affordance between find-a-save and ask-library intent, no answer-specific recovery/Stop, no indication answer scope may differ from results.
- No recent-query/history or saved-query surface; no cached/offline search mode or offline-specific recovery.
- Palette People means followed people only; collections title matching and five-item caps need intentional scope labels if retained. This is a current capability limit, not proof global people search was promised.
- Search list has no pagination/load-more/total/truncation explanation (root owns backend cap details). No relevance sorting controls or score explanation; Related is the only mechanism label.
- Matched text is shown in results but opening result does not deep-link/scroll to its matched passage (`row-data.ts:69` uses bookmark ID href only).
- SearchView/palette/omnibox interaction test coverage absent beyond pure helpers/static markup; retry, same-query refresh, held acknowledgements, query/filter races, account switching, keyboard/focus/back restoration remain regression-proof gaps.

## Preserve

- URL q+filters roundtrip, allowlisting invalid filters, meaningful real empty vs failed-search route messages, and clear-filter recovery.
- Shared token-based rows and focus styling; serif content/sans controls; semantic-only Related label; matched-passage snippets around terms; no manually inserted HTML.
- Sources required before answer rendering, sources linked, no +n-more source folding.
- Abort/cleanup fences suppress previous-view completions, stable effect dependency fields, manual submission avoids keystroke LLM calls on full route.
- Desktop palette uses cmdk/Radix primitives and debounced search; collections and followed people filtered locally; keyboard works opening/closing signed-out palette.

## Limits

Authenticated result accuracy, successful answer content/citations, account A→B, keyboard nested links, saved-result scroll restoration and signed-in desktop shell were inspected from source but not live-authenticated. No production query dataset was available. Existing passing tests are narrower than these workflows. No numeric whole-app audit score or WCAG compliance assertion is justified. Native/mobile-web/shared-backend reports are separate; root should deduplicate common issues.
