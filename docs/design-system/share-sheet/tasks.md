# Rich share-to-save sheet release

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

## Current outcome and next gate

- Outcome: the approved rich iOS share sheet is merged. The signed production build and its single submission finished. Apple processed build 31 as valid and assigned it to the existing internal Beta group.
- Next gate: none after this record is integrated into `main`. Production delivery and owned cleanup are complete.
- Owner: this release agent. Existing release authorization remains valid.
- Authorization: the user requested `$cosmic-mode full send to prod` on 2026-11-28. This covers task commits, pushes, review replies, merge and production iOS/TestFlight delivery to the existing internal Beta group. Public App Store release and audience expansion are outside this task.

## Implemented scope

The share sheet uses the unchanged approved charcoal/white Gargantua logo, serif page title, source, optional thumbnail and description. Safari supplies document metadata through its preprocessor. Other apps can use optional Apple Link Presentation. Metadata remains presentation-only. It does not enter the restricted share-key body or delay durable URL capture, Close or the existing 1.5-second completion interval.

The final lifecycle correction cancels optional preview work on both UIKit and extension-host background notifications. Capture uses a separate transport and retains its owner-bound recovery row. Repeated notifications are safe, and dismissed controllers reject late metadata.

[README.md](README.md) describes the renderer and fixture builder. [preview.html](preview.html) shows simulator controller captures. [history.md](history.md) retains the design changes, failed proofs, reviewer findings and recovery attempts.

## Release receipt

| Stage | Result |
| --- | --- |
| Source | PR [#268](https://github.com/pffreitas/cosmic-dolphin/pull/268) squash merged as `157efd6f4bac9f89244010738e9a924f5624952d` |
| Review | Independent GPT-6.1 Sol through Codex, high effort, PASS+NOTES for `2088eaf55e5e1fbd5f00134da4d8904374a5045e`; merged tree matches |
| CI | Both checks passed; [Mobile gate](https://github.com/pffreitas/cosmic-dolphin/actions/runs/46159109981/job/141023772108) |
| Production build | Local EAS production build, `1.0.0 (31)`, finished and signed-artifact inspection passed |
| Submission | [5dc4f38c-faeb-465f-bd3a-5b8f89795ff9](https://expo.dev/accounts/cosmic-dolphin/projects/cosmic-dolphin/submissions/5dc4f38c-faeb-465f-bd3a-5b8f89795ff9), `FINISHED` |
| Apple / Beta | `VALID`, unexpired, `IN_BETA_TESTING`; build `047ba9dc-dd1d-4768-9f93-3daa0ecfafec` is assigned to the existing internal Beta group |
| Backend | No task changes; compiler/image inputs match deployed `0eb3f751`; production health was checked |

Original base: `738681fde4e81154d0508f794629b50e2234b024`. Final review base: `0d665a98d7dfbc5d1bd65280b203b5aa4d822d9a`.

IPA SHA-256: `aa224d0ee903914e08fccd76963ea72c757f627627c69a7dbd2ad7e7ab01be7d`.

Both signed targets use version `1.0.0`, build `31`, minimum iOS `15.1`, the existing app group and shared keychain group. App Store profiles expire 2027-01-22. The bundle uses the production API/issuer, contains both approved logo marks and expected fonts, and excludes preview fixtures and animation atlases. Xcode optimizes PNG encoding. Decoded alpha and opaque colors match; partially transparent charcoal edges differ by less than one premultiplied channel value.

## Validation and proof limits

- Independent base controller: 20 focused native tests passed. Final controller: 25 tests passed. The four existing local-API/database publication tests were excluded from this UI gate.
- Three Safari preprocessor tests and eight real metadata/transport probes passed. Light, dark, error, queued, long-title/no-image and AX3 fixtures keep Close reachable.
- Held-save and repeated-background probes preserve the capture request and recovery row. Close completes once after acknowledgement and rejects late preview updates.
- Full mobile Jest: 43 passing suites, 340 tests, one skipped. Lint, TypeScript, token consistency, fresh API generation and Release extension builds passed.
- Real Safari host emission, normal production session, physical-device and spoken VoiceOver proof remain unverified. Simulator/controller, signing and TestFlight evidence are separate. These results do not claim physical or spoken accessibility acceptance.

## Release operation

Cloud quota is exhausted through December 1, so this release used the existing local EAS production/signing route. It allocated build 31 once and submitted the inspected IPA once. Apple processing does not justify rebuilding or reuploading.

The exact merged archive excludes environment, dependency and agent-hook files. A process-scoped `core.ignorecase=false` resolves the retained hook casing check. Shared Git settings and hooks were preserved. Expo Doctor retained the same multiple-lockfile, committed-native/app-config and SDK package warnings as build 30. Dependency inputs did not change; see [the existing home-parity receipt](../home-parity/tasks.md).

[release-31.json](release-31.json) contains the sanitized immutable receipt. Private raw receipts, IPA, debug symbols and verifier reports are retained in `/Users/paulo.freitas/.cache/cosmic-dolphin-releases/share-sheet-20261128T143335Z`. Follow the [release runbook](../../runbooks/backend-and-testflight-release.md) for a future release.

## Deferred animation and follow-up proof

The user explicitly said, “Let’s leave the animation out of scope for now and just use the logo mark.” Animation is deferred, not a release requirement. Meshy sources, packed Blender files and scripts remain outside the app at `/Users/paulo.freitas/.cache/cosmic-rich-share-deferred-animation`. A future animation task needs a new brief tied to the approved flat identity and fresh native proof. Owner: unassigned.

Future host/physical/spoken validation should exercise Safari sharing, backgrounding, save acknowledgement, Close and VoiceOver on the released build. Done means receipts from those actual surfaces. Owner: unassigned. No new tracker ticket or audience change was created.

## Cleanup and closure

The verifier servers and owned simulator claims are closed. The root iPad was returned to its initial shutdown state. PR #268 is unwatched. The active checkout and unrelated agent sentinels are retained. Private release artifacts and deferred design sources are retained for audit and future work. Owned local-build scratch and the build-31 Xcode archive were removed after preserving the IPA and both targets' debug symbols. Managed review checkouts and native fixtures remain for audit. This record completes documentation delivery when integrated into `main`. No further implementation or release step is required.
