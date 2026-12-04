# Rich share-to-save sheet

> Context: **active** — Maintained platform or identity implementation guidance; read only for this feature scope.

The maintained iOS share renderer is `apps/mobile/ios/ShareExtension/ShareViewController.swift`, separate from the in-app `/save` form. The article title, source, optional thumbnail and description appear in a compact preview. Safari supplies its document metadata via the existing preprocessor; other apps can use optional Apple Link Presentation. Neither waits in the durable save path, sends metadata in a share-key body, nor delays completion.

The latest user scope defers animation and uses only the approved static Gargantua logo. The sheet loads the existing `navigation-mark-charcoal.png` and `navigation-mark-white.png` resources, preserves their proportions and switches with appearance. There is no decorative animation component, atlas or custom illustration in the app. Existing native loading/status behavior remains intact.

## Native visual fixture and proof

`python3 scripts/build-share-sheet-preview.py` compiles the actual controller into the isolated `com.cosmicdolphin.ShareSheetPreview` simulator app. It writes only its own cache build. Install/open/interact through the owned T3 device command. Launch flags: `--error`, `--queued`, `--duplicate`, `--no-image`, `--long-title`, `--reduced-motion` (for the original loading indicator). The fixture bypasses capture, keychain and transport; it does not authenticate or modify the production app. Its builder creates a fresh preview bundle.

The Earthrise thumbnail is NASA's public Apollo 8 image `as08-14-2383`, downloaded from `https://images-assets.nasa.gov/image/as08-14-2383/as08-14-2383~medium.jpg`. Its shortened title/description are illustrative fixture copy, not evidence of a saved production bookmark.

`evidence/` contains native controller fixture captures. `preview.html` shows the current static-logo light/dark pair. These are **simulator controller fixtures**, distinct from Safari extension-host, signed-session, physical-device, spoken VoiceOver, LTE performance and TestFlight proof.

## Validation and scope

The native gate covers the exact static logo asset in each appearance, held preview/capture independence, stale completion after Close, metadata parsing, thumbnail downsampling, existing capture transport, offline queue, VoiceOver and 1.5-second auto-close. Safari preprocessor tests and token consistency passed during implementation. No API contract, backend or database code changed; database-backed native API fixtures are excluded from this focused UI gate.

Current verification: 25 focused native tests pass, a fresh Release extension build passes, and independent controller/metadata probes preserve capture and Close. Packaged resources contain the two approved logo marks with no animation atlas. Final light/dark simulator fixture captures use the static mark.

Animation exploration is deferred outside the candidate under `/Users/paulo.freitas/.cache/cosmic-rich-share-deferred-animation`. It retains the Meshy sources, packed Blender files and generation scripts for a future explicitly scoped continuation. The app project, runtime bundle and current preview have no animation references. `tasks.md` keeps the design history and current check receipts.

PR [#268](https://github.com/pffreitas/cosmic-dolphin/pull/268) merged the independently reviewed implementation into `main`. Production iOS/TestFlight delivery is authorized; [tasks.md](tasks.md) records each release stage and remaining proof. Android's share screen is unchanged.
