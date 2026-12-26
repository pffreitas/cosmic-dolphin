# Cosmic Dolphin mobile

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Expo 54 / React Native client using generated design tokens, the shared Plum palette and Supabase authentication. [Save + Today's 5](../../docs/specs/mobile-reading-app/2026-11-09-save-and-todays-5.md) defines capture and reading behavior; [the feature map](../../docs/README.md#mobile-feature-map) identifies later Home, navigation and parity amendments. [IMPLEMENTATION.md](./IMPLEMENTATION.md) describes connected behavior and proof limits; older prototypes remain exploration records.

## Development

Use Bun from the monorepo root:

```bash
bun install
bun run apispec:build
bun run dev:mobile
```

Set these public runtime values in `apps/mobile/.env`:

- `EXPO_PUBLIC_API_URL` — API origin, without `/api/v1`; native devices need a reachable host rather than the computer's loopback address.
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

From `apps/mobile`, `bun run ios` and `bun run android` build/install the native development client; `bun run web` starts the web target. In T3, use its device tools and bound command for UI interaction and never reuse another agent's device claim. The native share extension requires a development build; Expo Go does not include the custom native module/extension. Maintain committed native projects in place; do not run `expo prebuild --clean`.

## Quality checks

From `apps/mobile`:

```bash
bun x tsc --noEmit
bun run lint
bun run test -- --runInBand
```

Both clients consume `docs/design-system/tokens.json`; they share one palette. Run `bun run tokens` from the root after changing canonical tokens, and `bun run tokens:check` to verify generated files. Never hand-edit the generated theme. A color change reaches the web too. Interface rules are in [the design guide](../../docs/design-system/guide/native.html).

The mobile UI uses the generated `@cosmic-dolphin/api-client` for feed/discovery, digest, collection, reading, profile and conversation services. Existing bookmark/auth adapters remain compatible with offline caching and incoming share intents. API changes start in TypeSpec; generated client files are never hand edited.

Current Home follows the later headline/brief and For you requirements in the feature map, with Your last saves sections, ranked feed scopes and continue-reading behavior. The original daily-picks description is historical UI scope. Library remains private. Captures are persisted before transport and replay only for their owning account; latest confirmation edits remain durable through acknowledgement. Ordinary reading actions roll back on offline failure rather than entering a durable queue.

The current owner reader follows the saved-detail parity contract. It retains stored extracted article text, truthful truncation within the serialized response ceiling, and original-source access; older Brief/Read tab composition is historical. It supports private notes and pasted-text extraction recovery. Public-slug reading stays separate from owner endpoints/caches. Appearance, reading size and topic preferences persist per account on the device. Provider, form and sheet state must all be scoped by account, including stale completions. See [IMPLEMENTATION.md](./IMPLEMENTATION.md) for the integration boundaries and remaining native/session/accessibility beta checks.

## Internal builds

- `bun run build:dev:android`
- `bun run build:dev:ios`
- `eas build --platform android --profile preview --non-interactive`
- `eas build --platform ios --profile preview --non-interactive`

`.github/workflows/deploy-mobile.yml` runs mobile lint/tests before requesting EAS preview builds on pushes to `main`. To build for TestFlight, manually run **Deploy Mobile** on `main` with `destination: testflight`. This schedules an iOS production build with an incremented build number and automatic App Store Connect submission after build success; Apple processing follows upload.

The workflow requires `EXPO_TOKEN`, configured EAS signing credentials and the runtime variables above in the build environment. TestFlight submission uses the App Store Connect API key stored in EAS credentials, rather than a local `.p8` file. App Store release remains a separate action.

If a build was created but automatic submission failed, configure the missing submission credential in EAS, then rerun the workflow with `destination: testflight` and that build's UUID in `ios_build_id`. This retries submission without creating another build.

## Release verification

Follow the [backend/TestFlight runbook](../../docs/runbooks/backend-and-testflight-release.md) before release. A mobile scheduling job or EAS upload alone does not prove TestFlight availability: verify the deployed backend head, production STORE build, submission, Apple processing/compliance and intended beta-group assignment. Committed native projects can ignore `app.json` declarations, so verify the signed host configuration too.

Historical build-15 delivery and remaining beta proof live in [the task summary](../../docs/specs/mobile-reading-app/2026-11-09-save-and-todays-5/tasks.md).
Later Home and native changes are indexed in [the feature map](../../docs/README.md#mobile-feature-map).
These dated receipts do not establish the currently installed or available TestFlight build.
