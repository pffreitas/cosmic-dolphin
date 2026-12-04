# Comments audit

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

Base: `f134c2afd8e14a399f7e6eb097a912a5cc028f38`
Head verified: `7718c83542bcaa5f3f7e2847b56aae384895bb84`
Scope: newly added/modified comments and suppressions from `git diff BASE -- apps packages scripts bun.lock`; surrounding code read only to judge exceptions.

**Proposed deletions: 34 comment units across 14 files. Application edits: 0. Correctness/safety suppression MUST_KILL claims: 0.**

## Proposed deletions

Ranges identify exact current lines; for partially modified existing blocks only the changed lines are candidates. A unit is one contiguous comment/block, not one physical line. None qualifies for legal/license, public API contract, proven foreign constraint, allowed style suppression or unexpressible issue/RFC exception.

| Path | Lines | Exception reasoning |
| --- | --- | --- |
| `apps/api/src/tests/feed.test.ts` | 131–134 | Fake repository narration; not a public API or external constraint. |
| `apps/api/src/tests/feed.test.ts` | 1007–1009 | Section banner and local spec citation; describe tests, not an unexpressible constraint. |
| `apps/api/src/tests/feed.test.ts` | 1089 | Narrates immediately following likeTruth assignments. |
| `apps/api/src/tests/feed.test.ts` | 1099 | Narrates the preceding cloning assertions. |
| `apps/api/src/tests/feed.test.ts` | 1103 | Narrates the next unlike assignment. |
| `apps/api/src/tests/feed.test.ts` | 1136 | Our route/test clock choice; new Date assignments express it, no foreign requirement. |
| `apps/mobile/app/(tabs)/index.tsx` | 46–47 | Our component lifetime/state placement narration; owner-keyed remount and state declarations express it. |
| `apps/mobile/app/__tests__/home-rows.test.tsx` | 15–20 | Test architecture banner; mock/import boundaries already express it. |
| `apps/mobile/app/__tests__/home-rows.test.tsx` | 117 | Narrates source/age assertions. |
| `apps/mobile/app/__tests__/home-rows.test.tsx` | 149 | Narrates routing assertions. |
| `apps/mobile/app/__tests__/home-rows.test.tsx` | 311 | Narrates held-write fixture sequence. |
| `apps/mobile/app/__tests__/home-rows.test.tsx` | 318 | Narrates subsequent read sequence. |
| `apps/mobile/components/web-home/FeedItem.tsx` | 34 | Internal TARGET constant narration; no public API documentation or foreign constraint. |
| `apps/mobile/components/web-home/brief-preview.ts` | 1–10 | Module banner mixes local duplication/process narration and Hermes claim; no live Intl.Segmenter dependency exists in this code, so that claim does not prove the keep exception today. |
| `apps/mobile/components/web-home/brief-preview.ts` | 30 | Internal uncertainPeriod algorithm narration; not an external constraint. |
| `apps/web/app/dev/home/home-states.tsx` | 84–87 | Modified gallery narration only; leave pre-existing surrounding comment lines outside the audit. |
| `apps/web/app/dev/home/home-states.tsx` | 133–134 | Our fixture loader configuration narration; offline prop expresses it. |
| `apps/web/components/feed/__tests__/home-data.test.ts` | 10–17 | Test provenance/process banner; approved-prototype comparison is executable in the test. |
| `apps/web/components/feed/__tests__/home-data.test.ts` | 66 | Narrates omission assertions. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 20–26 | Test architecture banner; imports and mocks express the boundary. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 32 | Internal mounting helper narration; act usage expresses flushing. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 171 | Internal accessible-text helper narration; filtering and whitespace replacement express it. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 213 | Narrates source/age assertions. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 253 | Narrates omission assertions and local requirement ids. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 639 | Narrates held-write/open-return sequence. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 647 | Narrates cached payload sequence. |
| `apps/web/components/feed/__tests__/home-view.dom.test.tsx` | 653 | Narrates later read sequence. |
| `apps/web/components/feed/brief-preview.ts` | 1–10 | Same module banner and unproven live Hermes exception as native copy. |
| `apps/web/components/feed/brief-preview.ts` | 30 | Internal uncertainPeriod algorithm narration; not a public contract. |
| `apps/web/components/feed/home-data.ts` | 9–16 | Module scope/process narration; local feed-data reference is not an issue/RFC constraint. Server timestamp behavior is our own data boundary. |
| `apps/web/components/feed/home-view.tsx` | 525–526 | Our Redux ownership/layout-effect sequencing narration; not a foreign keep-list exception. |
| `apps/web/lib/store/slices/homeSlice.ts` | 7–18 | Module lifetime/epoch justification; exported state/reducer fields already encode the policy. No external keep exception. |
| `packages/shared/src/__tests__/repositories/feed-like-state.repository.test.ts` | 12–16 | Test requirements banner; tests express query count, membership and cache behavior. |
| `packages/shared/src/services/feed-ranking.service.ts` | 1807–1809 | Our cloning/filtering algorithm narration; outgoing flatMap and withLikeState express behavior. |

## Justified keeps

- Public API doc comments: exported `BriefPreview` fields (both platforms); native `Action.hitSlop`, `homeKey`, `homeList`, `HomeRow`, `HomeRow.opens`, `originalUrl`, `resolveHeart`, `useHomeFeed.readSeq`; web exported Home data types/fields and helpers, `HomeBookmarkRow`/row skeleton contract, modified HomeView/HomeFallback contract lines, `HomeViewProps.viewerId`, `ProvenanceRowProps.bookmarkTitle`, `UseReshareOptions.ownerId`, `OwnerChangedError`, `configurationFor`, `FeedClientAPI.setLike`, `HomeLikeRecord` fields, `nextHomeSequence`, `selectExpandedKeys`, `resolveHomeHeart`, `setHomeLike`; shared `PageLikeSubject`, `PageLikeState`, `FeedRepository.findPageLikeState`. These document caller-visible field meanings, routing, ordering, ownership or return semantics. An export alone is not the exception: these comments define those concrete contracts.
- Proven dependency constraint: `apps/web/vitest.config.ts:19–22` and `apps/web/vitest.dom-setup.ts:4–11`. Current installed manifests show web React/react-dom 18.2.0, root React 19.1.0, hoisted react-redux 9.2.0; web/mobile manifests require those separate React versions. The aliases and CommonJS resolver pin real external package resolution to the web renderer. Preserve the explanation of this split.
- Platform contract: `apps/web/components/feed/home-view.tsx:493`, `useHydrated`, documents React useSyncExternalStore server snapshot versus client snapshot; nearby implementation directly uses its server/client callback protocol.

## In-scope MUST_KILL refactor claims

These are comment-removal refactor targets under the role's own-code-surprise rule, **not proven user bugs or added release gates**.

- `apps/web/lib/store/slices/homeSlice.ts:57` (`homeSlice`): long module justification explains our epoch/lifetime policy; delete the banner, and express any remaining ownership/lifetime ambiguity through reducer/type naming rather than prose.
- `apps/web/components/feed/home-data.ts:18` (`HomeText` and module mapping boundary): remove module scope/hydration justification; any needed clarification belongs in mapping/type names rather than process narration.

No newly added/modified eslint-disable, @ts-ignore, @ts-expect-error, coverage-ignore or equivalent suppression was found. No correctness/safety suppression symbol is flagged.

## Skips and preservation

Generated docs/evidence and `.Jules/sentinel.md` were not audited. Unchanged comments were not candidates, including existing lengthy Home hydration/reshare documentation. Script and bun.lock diff contained no candidate comments/suppressions. Working state included modified `apps/web/next-env.d.ts` and untracked `.Jules/sentinel.md`; both preserved. No tests, application/config files, commits or PR actions were changed; only this report was written.
