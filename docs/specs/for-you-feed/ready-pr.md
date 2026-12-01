## Why
For you could appear empty while old or repeatedly served unread saves remained available. Readers can now recover that reading before public discovery.

## What changed
- Extend the finite ranker session with safe current/resurfaced own supply and public fallback after personal exhaustion.
- Open public cards by public slug; refill once after last-card acknowledgement while preserving rollback and owner fences.
- Reset web Save forms on account changes and suppress stale confirmations; local browser QA reproduced the inherited leak.

## Scope
For you on web/native. Following/Unread, API wire shape and schema are preserved. No merge, production release or TestFlight.

## Tradeoffs
Inherited native navigation covers Undo's center; its visible edge works. Actual browser network loss and exhaustive SQL/scale cases remain unproved. Linux image and signed/physical/spoken-accessibility proof are separate.

## Verification
- [Approved spec](docs/specs/for-you-feed/2026-11-28-for-you-feed.md), [tasks](docs/specs/for-you-feed/tasks.md), [coverage](docs/specs/for-you-feed/coverage.md).
- Serial backend: shared 580 / worker 48 / API 427; final API 60 / SQL 10. Native full 420 with 2 skips, final affected 54; web Home 62. Earlier source boundaries/failures retained.
- [Mac proof](docs/specs/for-you-feed/evidence/mac/README.md): 13 simulator and 12 real Next browser journeys using fictional local auth and real HTTP/services/SQL, including reading, public slug, acknowledged refill, rollback and A→B forms/requests.
- Supplemental Save fix: two red→green regressions; final web types/lint/accessibility/tokens and Next build pass.
- Sol ledger: 3/3 APPROVE on 226c066; no new round. Supplemental fix 13b0dad was locally verified after that reviewed head.

Created with GPT-6.1 Sol (high) in Codex / T3 Code.
