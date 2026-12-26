# Mobile web search audit — 2026-11-28

> Context: **historical** — Frozen Search audit at 775674e; historical source evidence, not runtime or execution authority.

Scope: current checkout `feat/landing-page`, SHA `775674e33316acd807d08ec41c21cea2be20a81e`. Read-only audit; no application, environment or test files changed. Current outcome: source inventory plus real browser DOM/layout/recovery evidence. Next gate: authenticated retrieval/answer and physical mobile-browser proof before solution acceptance. Owner: root search inventory. Blocker: available preview profile has no signed-in session and configured API at localhost:3002 was unreachable.

## Current flow

- Signed-in, below 768px: bottom Search is an action that scrolls to the page top and focuses/selects the header omnibox; it does not navigate to `/search` (bottom-nav.tsx:62-65,76-80). Sidebar navigation remains in a sheet below 1024px (app-shell.tsx:99-119).
- Header omnibox: URL saves, words submit on Enter and navigate to `/search?q=…`; it then clears/blurs (header-omnibox.tsx:97-109). Narrow placeholder shortens, keyboard badge hides below640px, but explanatory hint still mentions ⌘K. Header field is36px high with13.5px type.
- `/search` adds a second query input and always-visible filters: All/Unread/Read, collection, tag, date. Enter submits; each filter pushes a URL. URL is the persisted submitted state. Input is48px high,15px text, autofocus, default text keyboard metadata.
- Page runs a filtered GET and an unfiltered AI-answer POST concurrently on every query/filter change (search-view.tsx:98-136,161-177). Results follow the answer panel vertically. Search rows share LibraryRow and provenance; semantic-only hits carry Related and matched chunks can become snippets.
- Native mobile and mobile web are separate clients; this audit covers responsive `apps/web`, not Expo.

## Evidence

Source-confirmed means directly traced implementation, not physical-device proof. Browser-observed means T3 preview with desktop Chromium user agent and CSS viewport resized to390x844,320x667 and768x1024. This does not emulate mobile Safari, an OS keyboard, touch gestures or screen-reader operation.

Fresh coordinated dev server3069 provided hydrated current-checkout UI. Initial preexisting3058 produced missing CSS404 and JS500/404; this is an environment limitation, not a search product finding. No preexisting server was stopped. No auth was injected and no production data was written. Querying missing API produced real network failure and error UI, useful for recovery proof but not retrieval-quality proof.

Screenshots:

-390px idle, hydrated search: `/Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i3zkq-d7567f79.png`.
-390px failed-query state: `/Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i4hjs-e5695158.png`.
-320px failed-query state: `/Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i4oqu-8b7fb36e.png`.
-320px date dropdown: `/Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i4tfw-23d3eea5.png`.
-320px long URL-restored tag: `/Users/paulo.freitas/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx0i518a-7ed3578a.png`.

## Unique responsive findings and gaps

### MW1 — P1: main search controls fail the repository44px touch target rule

Evidence: source + browser geometry. Every read-status segment and filter trigger measured32px high at390 and320. Date dropdown options measured about31-32px. Clear filters is32px; retry36px. Header omnibox is36px and menu button34px by source. Compact bottom-nav cells correctly use44px minimum, so target adaptation stops at navigation.

References: `apps/web/components/search/search-view.tsx:278`,`:307`,`:330`,`:345`; `apps/web/components/ui/segmented.tsx:169`; `apps/web/components/ui/select.tsx:129`; `apps/web/components/ui/button.tsx:57`,`:61`; `apps/web/components/header-omnibox.tsx:129`; `apps/web/components/shell/app-shell.tsx:101`; `apps/web/__tests__/accessibility/semantics.test.tsx:271`.

Impact: frequent query-refinement controls remain desktop-sized on touch, making adjacent options less forgiving. This is a confirmed repository design-rule violation, not a claim that32px inherently fails WCAG2.5.8 (AA minimum is24px with exceptions). Existing test explicitly considers only the tab bar touch-first and cannot catch page-search target regressions.

### MW2 — P2: mobile Search action has no destination or current-state representation

Evidence: source. Search tab invokes focusOmnibox on the current page; it is the action branch and never sets aria-current. On `/search`, none of Home/Library/You is current. Tapping Search while viewing results scrolls to the top and focuses the empty save/search omnibox rather than the page query showing the current search. Submitting there creates a fresh search with all filters reset.

References: `apps/web/components/mobile/bottom-nav.tsx:62`,`:76`,`:111`; `apps/web/components/header-omnibox.tsx:106`; `apps/web/lib/chrome-actions.ts:35`.

Impact: a control styled like a destination behaves as a page action; users lose search context and can unknowingly drop filters while refining. Signed-in shell behavior was not browser-proven due unavailable session; code behavior is explicit. The action design is documented, so classify this as product/navigation gap rather than claiming an accidental implementation deviation.

### MW3 — P2: page search does not offer mobile search-keyboard metadata, on-screen submit or clear

Evidence: source + browser DOM. The input is `type=text`, `inputMode=''`, `enterKeyHint=''`, `autoFocus=true`, font15px. The form contains only filter buttons with type=button, no submit control. There is no explicit clear/reset action for the query. Header omnibox does set inputMode=search and dynamic enterKeyHint, so metadata is inconsistent between entry and results screen.

References: `apps/web/components/search/search-view.tsx:243`; `apps/web/components/header-omnibox.tsx:145`.

Impact: query submission relies entirely on the keyboard; quick clearing/refining is cumbersome. Missing explicit submit/clear are capability/usability gaps. Actual mobile keyboard label and autofocus behavior remain unverified; desktop resizing does not prove them.

### MW4 — P2: mobile hint promises a keyboard shortcut that is disabled at that width

Evidence: source. When a non-URL query is focused, header hint says “⌘K again for everything else” at every width. The badge hides below640px, and GlobalKeyboardShortcuts disables the binding below768px. GlobalCommandDialog renders nothing below768px.

References: `apps/web/components/header-omnibox.tsx:76`,`:182`; `apps/web/components/global-keyboard-shortcuts.tsx:29`; `apps/web/components/global-command-dialog.tsx:209`; `apps/web/hooks/use-mobile.tsx:3`.

Impact: small-screen users are told how to reach an unavailable surface. Hardware-keyboard users at small widths are also excluded because capability is inferred from width. Collections/people search from the palette has no equivalent within the mobile web search route. Source-confirmed; no physical keyboard proof.

### MW5 — P2: search controls consume a large permanently sticky area on a phone

Evidence: source + browser geometry. Query/filter form is202px tall at390 and320 with default filters; a long active tag creates242px. It remains sticky top56px as a single block. Add signed-in56px header and fixed bottom nav: over250px at the top is occupied before answers/results, even with no filters active. Results follow the uncapped AI answer rather than having a mobile-specific priority/condensation model.

References: `apps/web/components/search/search-view.tsx:227`,`:253`,`:367`,`:371`,`:394`; `apps/web/components/shell/app-shell.tsx:95`; `apps/web/components/mobile/bottom-nav.tsx:105`.

Impact: retrieval competes with a dense filter UI and automatic answer for scarce vertical space. This is a measured layout/design gap, not a proven keyboard occlusion bug. Need real keyboard+result-list proof and platform design choice.

### MW6 — P2: result and citation interaction targets do not adapt to touch

Evidence: source only. SearchRow delegates to LibraryRow, where title is a23px-per-line link; the article itself is not clickable. A short one-line result title is under44px, with separate small breadcrumb/provenance links. SearchAnswer source links are compact domain+favicon without touch minimum.

References: `apps/web/components/search/search-row.tsx:71`; `apps/web/components/bookmark/library-row.tsx:180`,`:201`,`:125`; `apps/web/components/provenance-row.tsx:110`.

Impact: tapping a preview/summary/thumbnail does not open the result, and small citations/crumbs require precision. Need actual result browser fixtures before assigning measured WCAG claims. Repository44px rule applies; no claim that every inline link violates WCAG.

## Shared web bugs independently verified here

### SW1 — P1: Try again does not rerun failed search

Evidence: source + browser behavior. Submit `memory` into unreachable configured API. Initial request produces one GET and one ask POST, then error. Click Try again: URL remains `/search?q=memory`, same error remains, performance resource API count remains2; no fresh search request. Later actions confirm it was not an asynchronous pending retry.

Cause: retry `go(view)` pushes identical URL; effect depends only on unchanged q and filter fields.

References: `apps/web/components/search/search-view.tsx:177`,`:179`,`:379`.

### SW2 — P2: deleting query and pressing Enter does not clear the submitted search

Evidence: source + browser behavior. On `/search?q=memory`, clear text and press Enter. Input becomes empty; URL remains q=memory and prior error remains. With successful retrieval, the same logic would retain prior results/answer. Submit returns early for blank draft and never navigates/reset state.

References: `apps/web/components/search/search-view.tsx:186`.

Distinction: missing clear button is MW3 gap; failure of blank submission to reset existing state is this reproducible bug.

### SW3 — P1/P2 depending on product priority: signed-out search displays an unusable private-library surface

Evidence: source + browser: unauthenticated `/search` returns200, public Sign in/Get started header, full query/filter UI and private-library promises. Search failure uses generic retry, not sign-in recovery. Middleware protects only `/protected`, not `/search`.

References: `apps/web/utils/supabase/middleware.ts:43`; `apps/web/app/(private)/search/page.tsx:25`; `apps/web/components/search/search-view.tsx:149`,`:359`.

This is auth UX/routing behavior, not proof of private data leakage: backend requests are authenticated and available API was unreachable in this proof.

## Shared source-confirmed areas for root/desktop consolidation

- Every filter starts another unfiltered answer request; answer/list scopes differ silently (search-view.tsx:98-136,161-177). No explicit ask toggle, stop or answer retry; errors only log and partial answer can remain without failure label (search-view.tsx:113-127; search-answer.tsx:47-71).
- Answer source titles exist in data but are discarded before presentation; repeated domains cannot distinguish articles (search-answer.tsx:57-61; search-data.ts:329-335). No claim-level citation structure.
- Page-specific loading/result count/error are not status/live announcements; input has label and radiogroup semantics, but asynchronous retrieval status is not announced by this surface (search-view.tsx:233,373,396).
- Tag choices come only from currently returned result tags plus active tag; initially disabled; no global tag lookup (search-view.tsx:193,308; search-data.ts:289). Refine facet options can disappear and capped results constrain discoverability.
- No recent queries/suggestions, no explicit relevance/sort controls, no result pagination, no local offline retrieval. These are gaps to decide, not all bugs or approved scope regressions.

## Strengths and verified nonissues

- Basic and long-tag layouts had no horizontal overflow at320,390 or768. Long active tag was clamped to available width; do not report fixed-width overflow without different evidence.
- Query input48px meets touch height; bottom-nav cells explicitly44px with safe-area padding.
- Input labels, radiogroup checked state/roving keyboard navigation, Radix select focus/selected options, visible input focus ring exist and were represented in browser accessibility tree.
- Query+filter URL state, back/refresh architecture, clear-filter action, semantic Related badge, matched snippets and shared result-row vocabulary are solid foundations.
- Answer guard prevents unattributed prose rendering with zero sources; every presented source links to the bookmark and none is folded into +n more.
- Light hydrated idle/error layout was inspected. Requested dark preference was set, but account/session/theme-specific dark result proof was not obtained; no invented contrast score.

## Remaining proof before solution design/acceptance

Authenticated mobile shell and real result/answer flows; iOS Safari and Android Chrome; OS keyboard viewport and dismissal; touch targets/gestures; VoiceOver/TalkBack announcements;200% text; account A→B during active search; back from reader/restored scroll; loading and partial answer failure; processing/newly saved items; actual API relevance and multilingual corpus behavior. Root and desktop/native audits cover shared backend/account logic separately.

No complete accessibility/performance/theming health score is assigned: available evidence does not establish signed-in results, physical interactions or full themes. Scoring untested dimensions would imply proof not obtained.
