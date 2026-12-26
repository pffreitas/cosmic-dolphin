# Native mobile search inventory — 2026-11-28

> Context: **historical** — Frozen Search audit at 775674e; historical source evidence, not runtime or execution authority.

Status: read-only audit complete. Next gate: design search/Ask per platform after choosing scope and closing runtime verification gaps. Owner: root search audit. No implementation or production changes.

Baseline: `/Users/paulo.freitas/ws/cosmic-dolphin`, branch `feat/landing-page`, HEAD `775674e33316acd807d08ec41c21cea2be20a81e`. Starting dirty work preserved; final git status remained identical. Native search uses shared React Native source for iOS and Android. Read current AGENTS.md, design/functional Library/search docs, Save + Today's 5's explicit unchanged-search scope and mobile BACKLOG item 2. Backlog prototypes are direction, not shipped behavior.

## Current flow

- Home and Library expose Search buttons that push `/search` (`apps/mobile/app/(tabs)/index.tsx:68`, `apps/mobile/app/(tabs)/library.tsx:93`). It is a native-stack modal (`apps/mobile/app/_layout.tsx:181`). There is no separate search tab in the current source.
- Quick search opens an autofocus input, 300ms debounce, GET `/bookmarks/search?query=...&limit=10&offset=0`. That endpoint searches PGroonga `quick_access`, orders newest first and excludes archive. This is neither the main `/search` hybrid API nor a general search_document/content search (`apps/mobile/hooks/useSearch.ts:21`, `apps/mobile/lib/api.ts:327`, `apps/api/src/routes/bookmarks.ts:804`, `packages/shared/src/repositories/bookmark.repository.ts:695`).
- Any nonblank query adds a `Search by meaning: {query}` row above literal results. Keyboard Search and that row both switch to an Ask view and POST `/search/ask` (`apps/mobile/app/search.tsx:59`, `:104`, `:318`). There is no semantic-results-only action.
- Ask replaces the editable query with a one-line label, streams an Answer card and renders a separate list of SearchResultCard rows. The back control resets the Ask UI and returns to quick search; main modal close is available only in quick view (`apps/mobile/app/search.tsx:168`, `:206`, `:224`, `:66`). Results open private bookmark detail by ID (`:54`, `apps/mobile/components/SearchResultCard.tsx:48`).

## Verified defects and gaps

Priorities: P1 = major usability/reliability/contract issue; P2 = workaround exists or capability gap. Proof is explicitly source-confirmed unless listed as probe/test. Source risks are not claims of demonstrated physical-device/account exposure.

### N1 — P1 — Ask loses valid events at ordinary network chunk boundaries

`apps/mobile/lib/api.ts:536–541` buffers an incomplete line but declares `currentEvent` inside each `reader.read()` iteration. If `event: chunk\n` arrives in read 1 and `data: {"text":"Hello"}\n\n` arrives in read 2, its event name is lost. Results, chunks, done and error can all disappear nondeterministically. A split done frame leaves the hook streaming forever. Server explicitly writes event and data separately (`apps/api/src/routes/search.ts:105`).

Probe-confirmed: extracted and executed the exact production parser against synthetic reader chunks, without altering source. Whole frames yielded Chunk("Hello") and Done; event/data lines split into separate reads yielded **zero callbacks**. This is transport proof, not a device/production reproduction.

### N2 — P1 — Streams have no terminal handling for EOF without `done`

`apps/mobile/lib/api.ts:532–534` breaks on EOF and never finishes or errors; final buffer/decoder is not flushed. `useAISearch` only clears streaming flags inside done/error handlers (`apps/mobile/hooks/useAISearch.ts:62–80`). A connection ending between frames, a dropped done event or a final line without newline can leave an indefinite loading answer. There is no request/read timeout, reader cancellation or resource release.

Probe-confirmed: a clean EOF after a valid Partial chunk emitted Chunk only, no terminal callback. UI indefinite-loading consequence follows directly from hook code; not observed on current native build.

### N3 — P1 — Reset/restart can revive callbacks from the previous Ask

`apps/mobile/hooks/useAISearch.ts:25–48`: cancellation is one shared boolean. Back/reset sets it true; executing the next Ask sets it false, admitting late results/chunks/done/error from the earlier stream into the new search. An old done can stop the new spinner, old chunks can join the new answer, and old results can replace new ones. No AbortController/request identity exists and there is no effect cleanup on unmount. Source-confirmed race; held-stream hook/provider test still needed.

### N4 — P1 — Clear query does not invalidate the running quick request

The blank-query branch clears rows but returns before incrementing request ID (`apps/mobile/hooks/useSearch.ts:24–33`). A held response from before Clear still equals the current ID and repopulates results, even after query is blank. The list always appends quickResults (`apps/mobile/app/search.tsx:122–129`), so stale results can appear on a blank field. Query edits also retain old rows through the debounce and subsequent fetch; loading is not set until the debounced request starts. Source-confirmed; no held-response screen test exists.

### N5 — P1 risk — Account change lacks a synchronous local-state owner fence

Quick query/results/error remain local when user ID changes; results are cleared only by empty query or fetch success/error (`apps/mobile/hooks/useSearch.ts:16–20`, `:55`). If A→B occurs with nonblank query, A rows remain during B fetch. Ask has no owner-change reset or per-owner callback check at all; execute captures user ID for background caching (`apps/mobile/hooks/useAISearch.ts:18–25`, `:46–53`, `:82`). SearchScreen activeView also remains local (`apps/mobile/app/search.tsx:37`). Root Stack is not keyed by account, and auth routing happens in an effect (`apps/mobile/app/_layout.tsx:128–131`, `:171`). Existing auth/provider/cache fences do not synchronously clear these private component fields.

This is **source-confirmed retention/stale-completion risk**, not verified cross-account exposure. Real A→B during active modal, held request and held stream still requires end-to-end proof. API requests remain user authenticated; do not conflate UI state retention with server authorization failure.

### N6 — P1 — “Search by meaning” and keyboard Search silently generate an AI answer

The row promises retrieval but directly calls `/search/ask`, and keyboard Search does the same (`apps/mobile/app/search.tsx:59–64`, `:104`, `:318`; `apps/mobile/lib/api.ts:512`). Ordinary search intent acquires answer generation, latency and failure modes without a distinct Ask decision. Main hybrid GET `/search` is not used by native at all. Source-confirmed behavior/product gap. Unified field/Ask design is explicitly future BACKLOG item 2 and was not part of the shipped Save spec.

### N7 — P1 — Structured provenance is discarded

Backend sends `sources` before prose (`apps/api/src/routes/search.ts:117`, `packages/apispec/search.tsp:69`, `:84`), but mobile SSE callbacks/parser have no onSources/sources case (`apps/mobile/lib/api.ts:498–503`, `:550–563`). AIResponseCard accepts only text/loading (`apps/mobile/components/AIResponseCard.tsx:10–13`) and renders markdown; it cannot display a guaranteed named source list. Separate “results found” cards are candidates, not explicit linked answer provenance. Source names in generated prose are probabilistic title mentions (`packages/shared/src/services/search.service.ts:290`) and cannot guarantee links/citation mapping. The native card sends markdown links to `Linking.openURL`, without in-app bookmark source routing (`apps/mobile/components/AIResponseCard.tsx:105–110`). Numbered citations/paragraph jumps are deferred backlog capabilities, but discarding existing typed sources is current contract/provenance drift.

### N8 — P2 — Error and empty states contradict each other; no direct retry

Ask empty condition does not exclude `aiSearch.error` (`apps/mobile/app/search.tsx:230–233`). Failed empty searches show “No results found / save more content” and “Something went wrong” together (`:247`, `:262`). Quick errors show Notice; Ask errors show raw message, neither offers retry (`:337`, `:262–281`). Non-2xx Ask returns only status, losing backend reason (`apps/mobile/lib/api.ts:518`). User must return to quick search/re-submit. Source-confirmed.

### N9 — P2 — Result retrieval stops at 10 without a way to see more

Quick hook hardcodes 10 (`apps/mobile/hooks/useSearch.ts:37`), never uses transport offset; FlatList has no onEndReached (`apps/mobile/app/search.tsx:349`). Ask service also fixes 10 (`packages/shared/src/services/search.service.ts:271`). “n results found” is the returned subset, not a known total (`apps/mobile/app/search.tsx:221`). No truncation explanation, pagination or broader results action. Source-confirmed. Backend hybrid pagination constraints belong to shared audit.

### N10 — P2 — No native collection/tag/read/date controls or scoped entry

The full native search screen has no filters; search calls carry query only (`apps/mobile/app/search.tsx:304–321`, `apps/mobile/lib/api.ts:334`, `:515`). Current hybrid contract already supports collection/tag/readStatus/dateRange (`packages/apispec/search.tsp:127–141`), but native bypasses it. Home/Library entry carries no collection context (`apps/mobile/app/(tabs)/library.tsx:95`). Ask this article/topic and suggested questions/recent searches are explicit BACKLOG item 2; include them as scope decisions, not shipped-feature regressions.

### N11 — P2 — Results do not explain literal versus related matches

Quick uses generic BookmarkCard with no query/highlights (`apps/mobile/app/search.tsx:117`). Ask SearchResultCard destructures bookmark and matchedChunks only, ignores match; truncates the first 200 characters of the first chunk rather than showing a matched span (`apps/mobile/components/SearchResultCard.tsx:25–34`). No keyword highlight or Related label. Main contract exposes match specifically for this purpose (`packages/apispec/search.tsp:11–15`, `:48`). A semantic result with unrelated-looking opening snippet gives little reason to trust its ranking. Source-confirmed.

### N12 — P2 — Two incompatible result presentations omit reading context

Quick BookmarkCard can show source, reading time, collection, processing state, but SearchScreen does not enable read state/actions (`apps/mobile/app/search.tsx:117`; `apps/mobile/components/BookmarkCard.tsx:13`, `:60–74`). Ask SearchResultCard shows source/title/snippet/tags/image, omits collection breadcrumb, reading time, read/archive/processing state and actions (`apps/mobile/components/SearchResultCard.tsx:38–100`). Returning from search to act on a save is mandatory. Search results omit useful triage context and processing is invisible in Ask cards. Source-confirmed product/UI gap, not necessarily an independently approved action requirement.

### N13 — P2 — Search mode and navigation create unnecessary edit/back friction

Ask query is a one-line noneditable label (`apps/mobile/app/search.tsx:187–196`); to revise it user must go back, losing current answer. There is no explicit Close/Cancel or Stop in Ask (`:175–198`). Custom back changes internal view while OS/system modal back dismisses the route; need actual iOS/Android gesture proof before declaring gesture defect. There is no query/history restoration after reopening modal. Source-confirmed controls/state gap; system behavior unverified.

### N14 — P2 — Offline search cannot rediscover already cached saves

Hooks always request network (`apps/mobile/hooks/useSearch.ts:37`, `useAISearch.ts:46`). Existing bookmark cache is written after results, but neither hook reads it/searches it; no offline notice distinguishing cached/local scope, no cached result fallback. Cached detail and offline library functionality do not imply offline search. BACKLOG item 4 defers broader downloads; document offline search as a design decision rather than assuming it was authorized for shipped Save release.

### N15 — P2 — Search async state is not announced accessibly

Quick loading indicator is unlabelled (`apps/mobile/app/search.tsx:331–334`), results count/empty/error containers have no live announcement or accessibility focus handoff (`:214–281`). Input and TopBar actions do have labels; result Pressables have roles with text children. AI skeleton has an accessibilityLabel (`apps/mobile/components/AIResponseCard.tsx:99`), but streamed answer completion/result availability is not announced. Source-confirmed missing announcement API usage; VoiceOver/TalkBack traversal and actual announcements remain untested, so no claim of total screen-reader failure.

### N16 — P2 verification gap — Native stream transport is assumed, never exercised by current tests

`apps/mobile/lib/api.ts:512–525` uses global fetch + response.body.getReader, with no native streaming adapter/fallback. App imports URL polyfill but no evident stream adapter; RN runtime support must be verified, not inferred from browser behavior. The two hook tests mock askWithStream/search and therefore bypass actual React Native fetch, SSE parsing, navigation, keyboard and UI (`apps/mobile/hooks/__tests__/useAISearch.test.tsx:55`, `useSearch.test.tsx:54`). Existing test run passed 2 suites/2 tests. Do not state getReader is definitely unavailable without a verified current native runtime.

### N17 — P2 verification gap — Keyboard, bottom insets, Dynamic Type and iPad adaptation need device proof

Quick alone wraps KeyboardAvoidingView; iOS padding, Android undefined (`apps/mobile/app/search.tsx:294–296`). Both views use SafeAreaView edges top only (`:173`, `:292`); Ask scroll adds fixed bottom padding (`:439`). Input is removed when entering Ask without explicit Keyboard.dismiss. Source contains no size-class/tablet layout despite signed native project targeting iPad (`apps/mobile/ios/Cosmicdolphin.xcodeproj/project.pbxproj:657`) and supporting iPad landscape (`apps/mobile/ios/Cosmicdolphin/Info.plist:73`). Long query labels/titles are line-clamped (`search.tsx:193`, SearchResultCard:58/65). These are verification targets, **not observed clipping or gesture bugs**. TopBarAction is 44×44 plus 8 hitSlop, so do not report an Android target violation solely from the visual 44 size.

## Strengths to preserve

- Private search endpoints remain authenticated and owner-scoped in query (`apps/api/src/routes/bookmarks.ts:793`, search.ts:61/87; repository:706).
- Quick results are virtualized FlatList with stable bookmark keys, debounce, and nonempty-query request-ID protection (`apps/mobile/app/search.tsx:131`, `:349`; hooks/useSearch.ts:33–54).
- Input/clear/close/back controls have labels; result cards have button roles. Semantic theme tokens and serif title styles are used consistently in these components.
- Quick and AI results warm the existing per-user bookmark cache; private detail navigation is correct for this private-library scope.
- Root native-stack modal honors Reduce Motion for navigation (`apps/mobile/app/_layout.tsx:181–187`). No evidence of disabled native back gesture.
- Loading, empty and error UI exists in both modes; problems are exclusivity, retry, ownership and terminal handling, not total absence.

## Evidence and limits

- Existing tests: `bun run test -- --runInBand --testPathPattern='use(Search|AISearch).test'` in apps/mobile passed 2/2 suites and 2/2 tests.
- Source-parser probe: whole SSE frames succeed; frame split after event line emits nothing; EOF without done has no terminal callback. No source changes, no database/API/LLM/production writes.
- Device tools inventory showed no open claims at start. Opened our own Scene Repair, iPhone17, iPhone18 and Pixel7 sessions; closed only these task-owned panel sessions with shutdown omitted. Did not shut down devices, close preexisting claims, change appearance/font scale, sign in/out or install/rebuild.
- Scene Repair has no main app (only share preview/test hosts). iPhone17/iPhone18 app named com.cosmicdolphin.app rendered an unidentified sidebar/omnibox shell that conflicts with current apps/mobile Home/tabs source, so those screenshots are **not proof of current native search**. Pixel7 main app is signed out; did not invent/request login or mutate a real account to force access.
- Current-checkout native search runtime therefore remains unverified. No current iOS/Android search screenshot, physical device proof, keyboard/gesture proof, dynamic text proof or rendered contrast measurement. A visual health score would be misleading; source audit is available and rendered dimensions are unscored.
- Native runtime gate should exercise real transport + screen for clear with held response, reset/restart with held old stream, A→B active search, fragmented SSE/dropped done, offline/401/500, result→detail→back, keyboard submit vs tap, large text, dark appearance, bottom insets and iPad layout.
