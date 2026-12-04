Current delivery: [feature PR #273](https://github.com/pffreitas/cosmic-dolphin/pull/273) merged into main at `c7fd5abe37d22f6817bde2279b35fb6b15bf5af6` after both PR checks passed on `2cca2de4`. [Round 4 APPROVE](../round4-review.md) covers the unchanged application inputs, including the supplemental Save correction on `ceaf2bbb`. All four rounds are used. Deployment and native distribution remain separate and unverified. Existing proof and limits below retain their stated boundaries. Earlier delivery restrictions below are historical.

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

# Mac continuation proof · 2026-12-01

Local feature journeys are complete: **13 native cases and 12 real Next browser cases pass**.
Ready-PR creation is blocked by T3’s linked-origin capability guard; no push or PR occurred. The exact blocker and prepared body are in tasks.md / ready-pr.md. Task-owned Metro/Fastify/Next servers and browser/device claims have been released; the fixture server removed all fictional users before the task database was dropped. Shared workloads remain running. No merge, deployment or native distribution is authorized.
The review ledger remains 3/3, APPROVE on `226c0662537f5e3f910d44f182f3b8062ea29739`.
No further agent/review round was started. A small inherited web Save owner fix was added during
this continuation and verified directly; it was not part of that earlier Sol-reviewed head.

## Source and environment

- Isolated Mac branch `for-you-feed-mac-validation`, starting exact published handoff
  `e98e3a9efe6f64bb84086fd0aaea858688624321`; implementation/base commits preserved.
- Fetched main remains `9c0b90f27b7fbe73d748bd756dff34ced518443e`. All three approved artifact
  SHA256 values match tasks.md. Untracked `.Jules/sentinel.md` was left untouched.
- Fresh T3 Device Hub claim: local iPhone 17 Pro, iOS 26.5,
  `F3CF81FA-5972-40A4-83EF-0D077C02B571`. Every UI action used the command returned by device_open;
  device_screenshot supplied visual inspection. No claim was borrowed.
- Existing installed simulator shell, current checkout's Metro bundle on 8087. Native projects,
  app configuration and dependencies have no diff against the effective base. No native binary
  was built or signed by this task. This proves simulator rendering of the current JS source.
- Colima had 2 CPUs / 2 GiB and eight shared containers. None was stopped, resized or reset.
  A new `for_you_mac_e98e3a9` database inside the existing **local disposable test container**
  held these fixtures. The shared `postgres` database was never reset/truncated by this run.
- Loopback Fastify 3039 supplies fictional auth only. Feed, detail, feedback, read/unread,
  counts, collections and ancillary reads use actual routes/services/ranker/SQL. Deliberate
  held/failed transport happens before route handlers; business success payloads are not mocked.
  Native/API fixtures were run sequentially, without truncating database suites.

## Observable proof

[Native results](native-results.json), [command evidence](native-commands.log),
[browser results and before/after form observation](web-results.json).

| Journey | Evidence |
| --- | --- |
| Native recovered 200-day-old, 12-served save → actual owner detail → mark-read → persisted read_at | [Receipt](recovered-reading.json), [detail render](native-recovered-detail.png) |
| Native last-card acknowledgement → exactly one fresh head; no caught-up before acknowledgement | [Held request](native-held-read.json), [held render](native-held-read.txt), [ack](native-after-ack.json), [caught-up](native-after-ack.txt) |
| Native Undo returns one card and clears read_at; failed ordinary write restores unread row | [Undo](native-undo-restored.json), [rollback](native-rollback.json) |
| Native mixed/pending-only, caught-up and onboarding | native-mixed/pending/empty/new `.txt`, `.png`, `.json`; [pending render](native-pending.png) |
| Native zero-library public → public slug; private revocation → unavailable with no private-detail fallback | [Public receipt](native-public-detail.json), [render](native-public-detail.png), [revocation](native-public-unavailable.json) |
| Native cached/uncached feed failure; active input/form and held request across A→B | native-cached-error, native-uncached-error, native-account-b, native-held-account-b, native-save-b receipts and snapshots |
| Browser Home → recovered owner detail → read → SQL; Undo → SQL unread | [Read](web-recovered-read.json), [Undo](web-recovered-undo.json) |
| Browser actual feedback menu; held acknowledgement → one fresh head; failed feedback rollback | [Held](web-held-feedback.json), [ack](web-ack-feedback.json), [state results](web-states.json), [caught-up render](web-caught-up.png) |
| Browser zero-library public slug and unavailable detail, without private fallback | [Public](web-public-detail.json), [unavailable](web-public-unavailable.json) |
| Browser mixed, pending-only, caught-up, first-save, initial failure | [State results](web-states.json) |
| Browser held last-card refill across A→B using real Supabase broadcasts and AccountObserver | [Held](web-held-refill.json), [completion](web-account-refill.json) |
| Browser active private Save form across A→B; old URL/note gone, dialog closed, field empty | [Before/after](web-results.json), [B render](web-account-b.png) |

The native command log includes the unsuccessful first attempts. Fictional token text is redacted.
The browser rows are actual `/my/dashboard`, `/bookmarks/[id]` and `/s/[slug]` routes, rather than
JSDOM route substitutes or the offline `/dev/home` gallery. The development-only `/dev/session`
driver is restricted to the exact fictional loopback auth URL and drives the real auth broadcast.

## Inherited form correction and checks

The private Save dialog originally kept A's URL/description while Home displayed B. A held A
save could also publish its confirmation in B. [Two red tests](web-form-owner-red.log) reproduce
those failures. NewBookmarkButton now remounts its controlled forms on the authoritative
owner epoch; both public/private completion handlers reject old-owner replies.
[Two green tests](web-form-owner-green.log), [final types](web-final-type.log),
[final lint/accessibility/token checks](web-final-lint.log), [Next build](web-build.log) pass.
Lint retains 110 existing warnings, no errors. The new tests' typing errors are retained in
[the failed check](web-form-test-type-failure.log); final type checking passes.

Previously completed backend/native/web gates retain their earlier source boundaries. They were
not broadly rerun: native product source and ranker did not change here. Frozen dependencies,
fresh local contract compilation and shared build supplied the artifacts needed by this Mac run.

## Failed setup attempts and limits

- The new database initially lacked the test image's auth schema and its role grants. Schema-only
  copying plus repository migrations and local grants fixed setup; no existing database data moved.
- A fixture profile field was misnamed; actual schema uses `handle_claimed_at`. The fixture slug
  was shortened to the existing 12-character contract. Neither required product/contract changes.
- Fake JWT signature encoding and a nonexistent `/auth/callback` route broke owner-driver attempts.
  The corrected driver encodes a valid fictional signature and uses existing app routes.
- Native onboarding intentionally has no Feed scope control. Unavailable native detail uses the
  existing generic error screen; web uses “This link isn't shared any more.” Fixture assertions
  were corrected to those actual states. Failed snapshots/results remain alongside final proof.
- **Base UI issue:** floating navigation covers the center of native Undo. Those components have
  no diff against main. Undo proof uses the visible right edge, derived from a fresh device rect;
  it does not claim the center hit target is repaired. No additional acceptance gate was added.
- The first native/browser detail proof omitted ancillary comments reads, producing a comments
  error. The final fixture server adds the actual comment service read; primary reading/public
  navigation proof remains valid. Deliberate 503/404 cases produce expected development error logs.
- A synthetic browser `offline` event with navigator still online did not establish network loss;
  it is not counted as an offline pass. Actual browser network-disconnection journeys remain
  unproved; existing controlled-transport/cache tests and native cache/error proof are distinct.
- Simulator auth, native signed capabilities, physical sessions, spoken accessibility and TestFlight
  are separate. No physical hardware or signed build was required for this continuation.
- Linux API/worker image builds remain **before-release** proof. Public duplicate-heavy scale,
  exhaustive permutations and other partial SQL rows remain exactly as marked in coverage.md.
  No production performance, deployment or distribution outcome is claimed.

## Rerun

Install frozen Bun dependencies and build contract/client/shared artifacts. Create a new task-owned
local database named `for_you_mac_e98e3a9` in the disposable test container, with that image's auth
schema and repository migrations. Never reset the shared database or run truncating tests alongside
these fixtures. The service refuses other hosts/ports/database names:

```bash
DATABASE_URL=postgres://supabase_admin:postgres@127.0.0.1:5433/for_you_mac_e98e3a9 \
TEST_DB_ALLOW_NONLOCAL=1 NODE_ENV=test \
bun --tsconfig-override apps/api/tsconfig.json scripts/serve-for-you-device-proof.ts

EXPO_NO_DOTENV=1 EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:3039 \
EXPO_PUBLIC_SUPABASE_ANON_KEY=fictional-mac-proof-key EXPO_PUBLIC_API_URL=http://127.0.0.1:3039 \
bun run --cwd apps/mobile start --port 8087

# Use a newly claimed device's exact command, never the historical session path.
FOR_YOU_AGENT_DEVICE=<command-returned-by-device_open> python3 scripts/prove-for-you-device.py
```

The native runner executes all cases by default. `FOR_YOU_RESUME=1` is only for resuming a retained
partial run. Browser UI journeys use T3 preview tools and the fictional `/dev/session` driver, with
`NEXT_PUBLIC_API_URL=http://127.0.0.1:3039/api/v1` and the same fictional auth URL/key on port 3001.
Stop task servers and remove only the task-owned database after the fixture exits and cleans its users.

## Delivery capability receipt

T3 `pull_request_create` rejected both explicit-Mac and default bindings with the linked-origin
restriction recorded in tasks.md. `t3_environment_links` returned `capability_denied`. Read-only
thread state confirmed the correct Mac worktree/branch and no PR. The authorized publication step
needs a local Mac session or full-access link; the prepared PR body requires no new user approval.

## Later full-send proof

[Release-input evidence](../release/README.md) now proves actual Linux API/worker images and fresh contract generation. This supersedes only that earlier release-input gap. PR publication and merge remain blocked by linked access and review coverage. Native/device and browser limits above remain unchanged.
