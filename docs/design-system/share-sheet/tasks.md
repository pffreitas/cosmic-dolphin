# Rich share-to-save sheet release

## Current outcome and next gate

- Outcome: approved iOS rich preview with the static Gargantua mark is implemented. Animation is deferred. Local native gate passed 24 tests; Release extension builds and light/dark controller fixtures passed.
- Next gate: finish full mobile checks, comment cleanup and independent shipping verification, open a ready PR, clear CI/reviews and merge. Then build production iOS once, submit once and verify actual Beta availability.
- Owner: this release agent. No current credential blocker.
- Authorization: user requested `$cosmic-mode full send to prod` on 2026-11-28. This authorizes task commits/pushes, PR review replies, merge and production iOS/TestFlight delivery to the existing internal Beta group. No public App Store or audience expansion is part of this release.
- Release state: uncommitted candidate; no PR or new production build/submission yet. Base and fetched `origin/main`: `738681fde4e81154d0508f794629b50e2234b024`. Production build counter read: 30.

## Approved scope

The share sheet renders the unchanged approved charcoal/white logo, serif page title, source, optional thumbnail and page description. Metadata is presentation-only and never delays URL capture or the existing 1.5-second completion interval. Preserve the restricted share-key body, durable queue, Close, offline fallback, VoiceOver and loading/Reduce Motion behavior. Animation remains out of scope.

The latest user correction was “Let’s leave the animation out of scope for now and just use the logo mark.” The user then requested production delivery after confirmation that the actual iOS code is implemented. README.md describes the implementation; preview.html shows current controller fixtures. The earlier design iterations and failed checks are retained in history.md.

## Delivery protocol

- Use cosmic-mode Shipping for this already implemented feature. One ready PR against main, one independent verifier in an isolated checkout. A verified PASS or PASS+NOTES plus current CI/review clearance is required before a guarded squash merge.
- Keep one review ledger. No arbitrary iteration cap was requested; record each verifier run and every meaningful fix without resetting history.
- Use repository-native checks and the release runbook. Preserve maintained iOS projects and agent hooks. Do not run clean prebuild or change shared infrastructure.
- Production endpoint is the existing production iOS profile and internal TestFlight Beta group. Cloud builds have recently failed on quota; resolve current availability before choosing the local production path. Use the exact verified artifact for one submission.
- Keep merged, production-build, submission, Apple processing and Beta-group states separate. Physical-device share, normal-session and spoken VoiceOver remain unverified; do not describe fixtures or signatures as those proofs.
- Backend has no source changes in this task. Bind any reused backend proof to unchanged compiler/image inputs and verify live health.

## Review ledger and proof

- Author proof before delivery: 24 native tests, Release simulator extension build, exact logo assets in both modes, held-preview independence/stale completion, metadata parsing and thumbnail downsampling. Static-logo screenshot pair is in evidence/.
- Comment review: Opus 5.5, Claude Code, xhigh. Reported 8 comments/12 lines to delete and two trivial fixes. Accepted the deletions, renamed `fromWebPage` to `hasPageMetadata`, and rebuilt the task-owned preview bundle from a fresh directory. No application behavior changed by those cleanups.
- Production preflight: EAS CLI 27.11.0 authenticated; existing signing/submission route and internal Beta group confirmed by the prior build-30 receipt. Live API health returns ok. New signed artifact and Apple state still pending.

## Implementation history

See history.md for the starting clean state, rejected/deferred artwork, original native failures, fixes and prior source-only check receipts. Deferred assets live outside the candidate under `/Users/paulo.freitas/.cache/cosmic-rich-share-deferred-animation` and are not release inputs.
