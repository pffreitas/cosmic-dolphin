# Mobile task path

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Start with [setup and local checks](../../apps/mobile/README.md), then the relevant entry in
[the mobile feature map](../README.md#mobile-feature-map). Save + Today's 5 defines capture/reader
behavior; later Home-row and For you amendments supersede older Home composition. Scene-lifecycle
repair defines native startup. For web-parity work read the parity/handoff path in the map.
Read only the affected requirements and prototype states, not the whole historical task ledger.

To look at a signed-in screen in a simulator without an account, run `bun run sample:mobile`.

Use generated `@cosmic-dolphin/api-client` for current contracts; existing bookmark/auth adapters
remain compatibility boundaries. [Architecture](../../apps/mobile/IMPLEMENTATION.md) describes
capture, owner isolation, restricted share keys and native scene lifetime.

- For interface work read [the design guide](../design-system/guide/index.html) and its
  [mobile page](../design-system/guide/native.html), which lists the shared parts in `components/ui`.
  Values come from `docs/design-system/tokens.json` through the generated theme, shared with web.
- Every async list/surface needs loading, empty, error and processing states. Preserve accessibility,
  reduced motion, text scaling and source attribution. [Design overview](../design-system/README.md).
- Maintain committed iOS/Android projects; never `expo prebuild --clean`. Preserve share extension,
  app-group/keychain capabilities, bundled fonts and test schemes. `app.json` alone does not prove signed config.
- Use T3 device tools and the bound device command when available. Never reuse or close a foreign claim.
- For account/capture/reading changes use [regression triggers](regressions.md). Ordinary reading
  writes roll back offline; durable capture is a separate queue contract.

Run mobile `bun x tsc --noEmit`, `bun run lint` and `bun run test -- --runInBand` after relevant
changes. Generate/build API inputs first on a fresh checkout. Native work additionally needs affected
XCTest/build/runtime checks; [the architecture guide](../../apps/mobile/IMPLEMENTATION.md) links the fixture.
A simulator, local fixture, signed capability inspection, physical/session proof and live spoken
accessibility result are distinct. Report missing evidence; never carry an old beta exception into new work.

## Builds and delivery

Always build on this Mac and deliver through TestFlight:
[build iOS locally and submit it once](../runbooks/backend-and-testflight-release.md#build-ios-locally-and-submit-it-once).
A merge no longer produces a build. Do not start EAS cloud builds or dispatch `deploy-mobile.yml`
unless the user asks for that; the plan's monthly allowance is small and shared.
Build and submit when the user's request covers a mobile build or release. If it does not, say in the
handback that the change is not on TestFlight yet.

## Capture and account-isolation entry points

Read only the boundary you are changing. Reproduce failures against existing tests before adding
another implementation of the same protection.

| Boundary | Source | Existing proof |
| --- | --- | --- |
| Save form, route prefill and confirmation | [Save screen](../../apps/mobile/app/save.tsx); capture tab redirects here | [Durable screen/provider/transport integration](../../apps/mobile/app/__tests__/save-durable.test.tsx) holds create/PATCH acknowledgement and switches accounts |
| Capture lifetime, owner filtering and replay | [CaptureProvider](../../apps/mobile/contexts/CaptureContext.tsx) | [Provider tests](../../apps/mobile/contexts/__tests__/CaptureContext.test.tsx) |
| Durable intent and serialized storage | [Save queue](../../apps/mobile/lib/save-queue.ts) | [Queue tests](../../apps/mobile/lib/__tests__/save-queue.test.ts) |
| Capture request/acknowledgement transport | [API adapter](../../apps/mobile/lib/api.ts) and [generated-client configuration](../../apps/mobile/lib/mobile-api.ts) | Durable integration suite above; extend API contracts only through TypeSpec |

For held confirmations or A→B switches start with the durable integration suite, not a new isolated
mock of the screen. Reset A's private UI immediately while retaining A-owned queued intent and
fencing stale completions; [regression triggers](regressions.md) define the behavior to prove.
