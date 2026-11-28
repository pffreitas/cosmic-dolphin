# Rich share-to-save sheet release

## Current outcome and next gate

- Outcome: approved iOS rich preview with the static Gargantua mark is implemented. Animation is deferred. Local native gate passed 24 tests; Release extension builds and light/dark controller fixtures passed.
- Next gate: obtain current-head shipping verification after the one-line extension-host background correction. The first Sol verifier passed head 705de8cf with notes; the correction and all 25 native tests pass locally. Then merge and deliver production iOS/TestFlight.
- Owner: independent Sol verifier for the shipping verdict; this release agent for merge and production delivery. Existing release authorization remains valid.
- Authorization: user requested `$cosmic-mode full send to prod` on 2026-11-28. This authorizes task commits/pushes, PR review replies, merge and production iOS/TestFlight delivery to the existing internal Beta group. No public App Store or audience expansion is part of this release.
- Release state: PR https://github.com/pffreitas/cosmic-dolphin/pull/268, head `705de8cfc15142f9f95246cb6b36695ea3d9b85e`, based on `0d665a98`. Original base remains `738681fde4e81154d0508f794629b50e2234b024`. No merge, new production build or submission yet. Production build counter read: 30.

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

- Shipping verifier startup failed on Opus 5.5 via Cursor at high effort with “You've reached your monthly usage limit.” No verification ran. The failed task was stopped. T3 orchestration forbids a harness change without a user override; pending choices are the same Opus model through Claude Code or waiting for Cursor quota. Full mobile checks and package preflight are complete.

- User override: “use sol 6.1 via codex.” Fresh independent verifier uses `gpt-6.1-sol`, standard Codex provider, high reasoning effort, isolated checkout. The Cursor task remains failed/stopped. No model or release permission remains pending.

- Verifier device incident: the shell-created 2CA simulator was absent from T3 inventory. F3CF returned a bound command, but install refused DEVICE_IN_USE for another task; no install/UI was dispatched. Base/head native test runners had already passed 20/20 and 24/24 there, so surface proof remains outstanding. Root closed only its own t3-63c809f83d6850584be886ed claim on 17E84CCF-C501-4CBF-B3C2-6A818C8B96CF without shutdown, and directed the running verifier to acquire a fresh claim on that now-free T3-visible device. The other task's claim was left intact.

- Sol verified real metadata loading and the rendered iPhone controller, but showed the documented extension-host background notification did not cancel the optional preview. Root reproduced this in `testExtensionHostBackgroundCancelsOnlyOptionalPreview`: one failing assertion on the current code. Added that host notification to the existing idempotent preview cancellation path; original UIKit/loading/capture behavior is preserved. Regression and full focused native gates are running on a separately claimed iPad simulator to avoid the verifier's iPhone session.

- Independent verifier 1: GPT-6.1 Sol via Codex, high, PASS+NOTES posted on PR #268 at head `705de8cfc15142f9f95246cb6b36695ea3d9b85e`. Base 20/20, head 24/24, eight actual metadata/transport probes and three preprocessor tests pass. Original exploratory subsecond LP cancellation expectation failed but was not an approved requirement; actual capture/Close and dismissed-title proofs pass. Owned fixture server and simulator claim were released by the verifier. Report retained in the owned release cache as `verification-705de8cf.md`.
- Lifecycle correction: one host-notification regression test failed before the change, then all 25 focused native tests passed on the owned iPad. Release extension build passed. Current-head verification must cover this one-line observer addition before merge; no new scope or release permission is required.
