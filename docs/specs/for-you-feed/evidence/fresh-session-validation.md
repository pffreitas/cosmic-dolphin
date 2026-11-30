# Fresh-session validation — 2026-11-30

Source: clean `for-you-feed-fallback` at `3f8d07a0fc07ffc50259516a8fe9e3348f37cb96`. Only documentation and proof artifacts changed during this continuation. Effective base and fetched main remain `9c0b90f27b7fbe73d748bd756dff34ced518443e`. Approved spec/prototype/approval hashes remain unchanged.

## Current Home browser proof

Actual Next development `/dev/home` route, real HomeView/adapter/shell components, existing synthetic shared fixtures. No production login, writes or server were used. Fixture mode disables business writes. This is separate from the renderer → listening Fastify → SQL journeys already recorded in round1-client-fixes.md.

[Machine results](web-render-layout.json): **36 cases, zero failures, no page errors, no content-image requests**. Widths 320/390/1280, pixel scales 1/2, light/dark, For you/Following/Unread. Existing verifier checks text wrapping/clipping/contrast, control contrast/target sizes/viewport containment, overlapping footer controls, expansion content and keyboard order/focus rings. This does not measure spoken accessibility or establish every page element's contrast/overflow.

Eight additional state checks passed: populated, row cases, paging, loading, new user, empty Following, error with retained cards/Retry, offline with retained cards. Row cases contain mixed pending plus reading, public-slug cards, a missing-slug fixture and long/unbroken text. These are synthetic inputs, not evidence that the ranker returned those rows. Missing-slug fixture intentionally has no usable public link.

Saved and visually inspected light screenshots: [390 CSS px](web-home-390.png), [1280 CSS px](web-home-1280.png). Preserve existing shell, Saving now, Continue reading and headline/brief list. The Next development indicator is visible. Screenshot capture does not prove live public navigation, recovered-content actions, last-card acknowledgement, Undo/rollback, active-form account switching, pending-only/caught-up or uncached offline. Those behavioral proofs remain at their documented renderer/controlled-transport/HTTP boundaries; full browser/device acceptance is not claimed.

Reproduce from repo root with installed dependencies and a local Chromium/Playwright core:

```bash
# In apps/web; fictional values satisfy the root layout, with no signed-in cookie.
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:59999 NEXT_PUBLIC_SUPABASE_ANON_KEY=fictional-render-proof-key bun run dev
# In repo root; provide local module/executable paths.
PLAYWRIGHT_CORE_PATH=/path/to/playwright-core CHROMIUM_PATH=/path/to/chromium node docs/specs/for-you-feed/evidence/web-render-runner.cjs
```

The runner executes the repository's existing scripts/verify-home-rows-layout.js. It writes the results/screenshots and closes its own browser. It requires task-owned port 3001. Stop the server after use.

Initial T3 preview failed with `Preview automation navigate timed out after 15000ms.` and `Preview automation waitFor timed out after 60000ms.` Server output showed root layout's missing Supabase URL/key and HTTP 500. The server was restarted with fictional local values; no environment file was edited. After two failed preview calls, the developer-authorized fallback used local Chromium automation. The task-owned preview tab was closed.

## Native environment

Device discovery succeeds; local hub 0.26.1 and agent 0.21.41 report ready. Android platform available, **devices: []**. `device_open({hostId:"local", platform:"android"})` returned exactly:

> No android devices were found on host local. Call device_list to see why.

Follow-up device_list still returned no devices. iOS reason: `iOS Simulators need macOS with Xcode.` No device claim exists, no alternate device-driving method was attempted, and no Android/iOS binary/session/accessibility proof was produced. An available Android emulator is sufficient for the requested native feature proof; no physical phone is required.

## Delivery

No implementation changes or new review rounds; persistent ledger remains 3/3 APPROVE. No push/PR/merge/deploy/TestFlight. Native device acceptance remains incomplete. Linux API/worker images remain required **before release**, independently of PR creation. Existing shared infrastructure was left untouched. Prior thread was read and is already settled.

## Fresh Android discovery retry — 2026-11-30

New continuation started on clean `for-you-feed-fallback` at `2c2c3550b943517c2dff19a5d9a3f5ef5c32f3f9`, after the operator reported that the Android emulator should now be available. Initial `device_list({})` again reported local hub 0.26.1 and agent 0.21.41 ready, Android available, `devices: []`, `open: []`.

With no device ID returned, `device_open({hostId:"local", platform:"android"})` failed exactly:

> No android devices were found on host local. Call device_list to see why.

Following that advice once, `device_list({hostId:"local"})` returned the same ready host with `devices: []` and `open: []`. Dependent device validation stopped. No claim was acquired, so no bound agent-device command or device screenshot was available. No alternate driver, emulator installation, shared infrastructure change, app server or production write was attempted. iOS remains unavailable: `iOS Simulators need macOS with Xcode.`

No implementation or approved artifact changed; no tests were rerun and no review round was consumed. Remaining proof is unchanged: native recovered old/repeated reading and public navigation, pending/empty/error states, acknowledged last-card refill, Undo/rollback and account fences; feature-specific browser journeys also remain open beyond the previously recorded fixture/renderer/HTTP layers. PR remains unopened; no push, merge, deployment or binary/TestFlight work occurred.
