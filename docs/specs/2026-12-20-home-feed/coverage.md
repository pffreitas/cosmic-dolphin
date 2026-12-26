# Home feed coverage

> Context: **reference** — Dated requirements or evidence from current main; inspect its named source revision and later amendments before acting.

Contract: [approved C10](../2026-12-20-home-feed.md). Copy review: [copy-review.md](copy-review.md).

Test files are named by their last part: `home-return.test.tsx` is `apps/mobile/app/__tests__/home-return.test.tsx`, `home-edition.dom.test.tsx` is `apps/web/components/feed/__tests__/home-edition.dom.test.tsx`. "Live" means the real API, web app and mobile app against a disposable Postgres with fictional readers and a stub for sign-in, on 2026-12-21. "Gallery" means `/dev/home` with sample content.

## Requirements

| ID | Proof |
|---|---|
| FR-1 One Stream | `home-edition.dom.test.tsx`, `home-edition.test.tsx`: no greeting, date, scope copy or tabs. `?scope=` is not read by `my/dashboard/page.tsx`. Live on web, iOS and Android |
| FR-2 The pair | `home-lead.test.ts`: stored from the existing calls, replaced on retry, cleared by an unusable source, absent from search text. `home-item.test.ts`: 80 and 160 scalar limits, blank halves, trailing "…" |
| FR-3 Copy on Home | `home-cards.dom.test.tsx`, `home-rows.test.tsx`: pair, fallback, Brief, Description, followed-card actions. `home-item.test.ts`: owner title first |
| FR-4 Your last saves | `home-sections.service.test.ts`, `home-edition.test.tsx`: five newest, failed and private kept as plain tiles, heading opens Library, Save stays pressed. Live: a new save waits for a refresh |
| FR-5 Topic shelves | `home-topics.test.ts`, `home-sections.service.test.ts`: the "Based on 8 saves" example, skipped topics, multi-tag saves. 34 shared placement cases. Live: shelves after stories 1 and 3 |
| FR-6 Heroes | `home-item.test.ts`: `og:image` must be in the readable body, YouTube poster, ineligible saves. Failed image leaves a text card in both clients |
| FR-7 Back and the dolphin | `back-and-dolphin.test.tsx`, `home-return.test.tsx` (drawer's Home). Live on iOS and Android, with each platform's own keyboard open on Search |
| FR-8 Held edition and return | `home-return.test.tsx`, `home-removals.test.ts`, `library-removals.test.tsx`, `home-edition.dom.test.tsx`, `home-removals.dom.test.tsx`, `homeSlice.test.ts`. Live on web and in the gallery on both phones: the story returns to the same offset, and the next one takes the place of a removed one |
| NFR-1 Sections p95 ≤250 ms | 28.7 ms at 10,000 saves, 300 tags and 200 feedback rows |
| NFR-2 Feed page ≤30 ms over today | First page 51.0 ms against 110.2 ms before. Next page 21.0 ms against 42.6 ms |
| NFR-3 No new model call | `home-lead.test.ts` counts calls. Cost is in the [copy review](copy-review.md) |
| NFR-4 Old and new together | `feed.test.ts` through the generated client, both directions |
| NFR-5 Nothing in logs | `home-lead.test.ts`, `feed.test.ts` logger spies |
| NFR-6 Same on web and mobile | One fixture, [`home-placement.json`](../../../packages/apispec/fixtures/home-placement.json), in both client suites |

## Error handling (§8.6)

| Condition | Proof |
|---|---|
| No valid pair, or a failed, processing or private save | `home-item.test.ts`, gallery `failures` and `fallback` |
| Owner retitles | `feed.service.test.ts`: a cached lead is never served after a rename |
| Reprocess or scoped retry | `home-lead.test.ts` |
| Sections fail | `home-edition.test.tsx`, `home-edition.dom.test.tsx` |
| Image fails to load | `home-rows.test.tsx`, `home-cards.dom.test.tsx` |
| Account switch in flight | `home-owner.test.tsx`, `home-return.test.tsx`, `home-edition.dom.test.tsx` (including away and back before the server answers). Live: the second reader saw none of the first one's rows |
| Removed, done, put off or silenced here | `home-return.test.tsx`, `home-edition.dom.test.tsx`. Live: Mark as read and Mute |
| Changed on another device | `home-return.test.tsx`, `home-edition.dom.test.tsx`: the edition is unchanged until a rebuild |

## Screens

| Where | States seen |
|---|---|
| Web gallery, 390 and 1440 px, light and dark | 18 states, plus two at 899 and 900 px |
| iPhone 18 Pro, iOS 27 | populated, fallback, failures, few, muted, sections, row-cases, account, progress, saving, capture-failed, offline, caught-up, first, loading, error, first-error, library. Dark, and the largest accessibility text size |
| Pixel 7, Android 14 | populated, fallback, few, sections, saving, offline, first, loading, error, library |

## Not proved

- VoiceOver and TalkBack were not listened to. Labels and focus targets are covered by tests and read from the accessibility tree.
- At the largest accessibility text size a long word can break inside a small shelf card.
- One debug build crashed twice on Android during its first launches with no API to reach (`getChildDrawingOrder() returned invalid index`, raised by React Native while drawing). It did not recur in later launches of this branch or its base, and its cause is unknown.
- No physical device and no hosted environment were used.
