# Mobile task path

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Start with [setup and local checks](../../apps/mobile/README.md), then the relevant entry in
[the mobile feature map](../README.md#mobile-feature-map). Save + Today's 5 defines capture/reader
behavior; Unified timeline amends Home; scene-lifecycle repair defines native startup.
Read only the affected requirements and prototype states, not the whole historical task ledger.

Use generated `@cosmic-dolphin/api-client` for current contracts; existing bookmark/auth adapters
remain compatibility boundaries. [Architecture](../../apps/mobile/IMPLEMENTATION.md) describes
capture, owner isolation, restricted share keys and native scene lifetime.

- UI values come from `docs/design-system/tokens.json` → `color.mobile` → generated theme.
  Use the Plum override, preserve web tokens, serif content titles and sans controls.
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
Build/sign/submit only within current scope and follow the [release runbook](../runbooks/backend-and-testflight-release.md).
