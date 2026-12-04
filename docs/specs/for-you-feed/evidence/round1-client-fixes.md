# Round 1 client corrections

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

Goal: eligible reading remains available after concurrent last-card actions, with independent failed-write rollback and owner fences.

Started on `for-you-feed-fallback` at `a9897d171ab760e10d714f0ba47495e59b072d54`, effective base `9c0b90f27b7fbe73d748bd756dff34ced518443e`. Starting changes were only the untracked approved spec, approval, prototype, tasks and coverage artifacts. Those files were preserved. This worker did not change tasks, coverage or the review ledger and did not request another review, open a PR or release.

Native retains BookmarkActions as the single write owner. Its pending-removal set drains before it publishes the acknowledged completion generation. Per-item versions still govern rollback; each newer action invalidates held refill acceptance. Existing owner-bound write queues and Undo remain intact.

Web tracks independent removal filters. Server props and refresh reads cannot resurrect pending/accepted removals. Failure removes only its own filter and restores missing failed rows at their source positions, without restoring successful independent removals. Empty recovery waits for outstanding writes and uses owner/scope, input and action generations. Active owner captures gate first-save onboarding and select pending-specific copy.

## Reproduction and verification

- `round1-native-repro.log` reproduces both reverse-completion failures and S3's obsolete copy assertion (3 failed, 45 passed).
- `round1-web-repro.log` reproduces both reverse-completion failures (the earlier failure is lost; later success refills before earlier acknowledgement).
- `round1-native-full.log` passes the full native suite, 420 passed, 2 skipped across 44 passing suites. This ran after the copy update, reverse-order fetch tests and held-refill Undo test. Afterwards the completion marker changed from a boolean to a numeric generation and the opt-in HTTP fixture was improved; `round1-native-final.log` reruns the three affected suites after that change.
- `round1-web-final5.log` covers actual Home DOM and held generated-client fetch, including reverse success, earlier failure after later success and replacement props, pending filtering, a newer action during held refill and owner capture gating.
- `round1-native-type2.log`, `round1-web-type3.log`, `round1-native-lint2.log`, `round1-web-lint5.log` record type/lint checks. Lints retain existing warnings; no application timeout was increased.

## Renderer to listening backend

Run serially from repository root, with the disposable test DB already available and no competing database tests:

```bash
bash scripts/prove-for-you-renderers.sh web
bash scripts/prove-for-you-renderers.sh native
```

The runner starts `serve-for-you-renderer-proof.ts` on a loopback ephemeral port, seeds its own fictional user and a 200-day-old own save with 12 passive serves, and removes only its fixture on exit. It does not truncate, migrate or touch shared containers. All feed/detail/mark-read business responses come from the running Fastify routes, real shared services/ranker and disposable SQL. Fictional authentication exists only at the route adapter. Auxiliary collection/reading routes call the existing services. No business responses are mocked.

`round1-web-http2.log` passes real Home DOM → owner link → actual BookmarkDetail composition → existing default mark-read service/client → HTTP → persisted `read_at`. JSDOM cannot perform Next navigation; a route-loading adapter follows the actual Home href and fetches the owner detail contract before rendering the real detail component. This is not a running Next browser route proof.

`round1-native-http-final.log` passes real Home renderer → Expo Router owner route → actual BookmarkDetailScreen → existing BookmarkActions → generated client → HTTP → persisted `read_at`. The React Native Jest environment's fetch/XHR and Expo fake timers do not provide real networking, so the opt-in fixture supplies a fetch-compatible Node HTTP transport and explicitly pumps Expo timers while waiting on real IO. It does not substitute MobileAPI or action business results. This is renderer plus real HTTP, not native binary/render/device proof.

The stronger replacement-props regression initially issued an unnecessary refill before React committed restored rows (`round1-web-final4.log`). Updating the controller snapshot synchronously on rollback fixes that timing.

Earlier HTTP attempts remain in `round1-*-http*.log`. Web's first attempt asserted SQL before the optimistic action's acknowledgement; polling persisted SQL fixed the proof. Native attempts exposed Expo fake timers, non-networking fetch, undici timer interaction and duplicate Mark-as-read controls. The final test uses the real sheet action and finite IO pumping. Bun emits a directory-mismatch diagnostic on fixture cleanup with `--tsconfig-override`; cleanup still completes and both runner commands succeed.

## Remaining boundaries

No browser screenshots, focus/overflow/contrast measurements, native device/session/accessibility or signed binary proof, or Linux image builds were produced. Those gates remain open. Native device access was already disabled; shared Docker infrastructure was left untouched. The existing feedback cascade/spec discrepancy remains with the parent; no schema change was made. This work uses no additional review round.

Principle applied: Model the Domain shaped the pending-removal set and completion generation, retaining each existing controller rather than introducing a new action architecture.

Implementation and rerunnable proof committed as `44e549a`. Final affected native run passes 54 tests (one opt-in HTTP test skipped); final web run passes 61 (one opt-in HTTP test skipped). Both opt-in HTTP tests passed separately through the runner. Final typechecks and lints passed; lint warnings remain. Logs were stripped of ANSI escapes and contain only fictional fixture identities. No task-owned server remains running.
