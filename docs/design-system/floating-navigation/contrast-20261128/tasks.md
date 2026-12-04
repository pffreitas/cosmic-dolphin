# Floating navigation contrast · 2026-11-28

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

**Current outcome:** contrast refinement live on web and iOS 1.0.0 (29) available in the existing internal TestFlight Beta group; source `9aa23ebf` pushed.
**Active gate:** production delivery complete; exact source, signed artifact, Apple state and Beta membership verified.
**Next gate / owner:** physical signed-session/spoken accessibility acceptance remains separately open / device QA or user.
**Blocker:** none; EAS cloud credits remain exhausted, use the tested local signing path.

## Approved refinement

User: “We need to bring more contrast to the floating button.” Keep the 48px circular hamburger,
16px safe-area offsets, 95% opacity and gentle shadow. Change only the floating control to an
ink fill/light glyph in light mode and light stone/dark glyph in dark mode. The menu retains its
existing destinations, focus behavior and touch target. Tablet and desktop retain their chrome.

## Source and proof

Starts at pushed `0837ab7c74ee101dc526fb085707343cdcbade35` on `main`; fresh fetch finds no incoming
commits. Preserve the prior header release task record and final receipt. Source JSON owns both
clients' nav-surface; regenerate all outputs. Floating glyph uses accent-fg; hover/press uses
accent-hover. The existing contrast gate now checks the actual glyph/fill combination across
black/white content extremes and additionally requires 3:1 for the button against all page grounds.
The offset focus ring remains tested against the page. Historical bar-label/focus-on-fill
compositions are superseded; none of those inks render on the floating fill now. Floors remain 4.5/3.

Native 340 tests, web 421 tests, generator 11 tests pass. Both typechecks and lint gates pass.
The first native lint invocation used the wrong cwd and did not execute; corrected and passed.
The first web fixture returned 500 because this checkout has no public Supabase environment;
restarted with fictional loopback config, without changing environment files or production auth.
Native and web light/dark render captures are in this directory. They show strong contrasting
fills, retained soft shadow and the existing hamburger. Native uses current JS/assets in the
existing Debug simulator host; this is distinct from a new signed binary or physical/session QA.

## Production progress

Source `9aa23ebff17f810fa89dbc7e10b6aa540dd2a05a` is pushed on `main`.
[Web workflow 46145643348](https://github.com/pffreitas/cosmic-dolphin/actions/runs/46145643348)
succeeded. Deployment `6b2a8a00-88a2-422e-9da9-038a153bf2ed` is ACTIVE at the exact source tag;
public CSS serves both new nav-surface values (`#25221ff2`, `#eae7e4f2`).
Native local production archive and signed app/extension 1.0.0 (29) passed inspection: signatures,
profiles, shared entitlements, production API/issuer, 29 serif assets, starfield and new contrast
palette in the actual JS bundle. IPA SHA-256
`4737c5aacafb07b6c7ce2d5b9797e688a49b4ce78312c1072fc5ee1e1fe2cb2d`.
One [submission f88490fe](https://expo.dev/accounts/cosmic-dolphin/projects/cosmic-dolphin/submissions/f88490fe-cd20-48ce-a8fe-59f264d0c955)
FINISHED at 12:42:22Z on November 28. First Apple read still showed 28 newest; processing and
actual Beta membership remain pending. No new group/testers, duplicate upload or backend deploy.
Temporary signing credentials and task-owned build workspace removed; IPA and restricted receipts
retained. Process-scoped Git config routed EAS casing checks to a private file; shared ignorecase
remained true. Metro/fixture/web server stopped, browser closed, device appearance restored and
this task’s claim released without shutdown. Environment files and hooks remain intact.

## Final availability

Apple iOS **1.0.0 (29)** is VALID, IN_BETA_TESTING and unexpired. Exact build `de3d4b6a-22fc-4eab-bc45-3a52ae010019`
is present in the existing internal **Beta** group through its actual build membership.
[TestFlight](https://appstoreconnect.apple.com/apps/6758127357/testflight/ios) ·
[final sanitized receipt](release-evidence.json). No audience expansion or repeated upload.
Mobile quality passed; automatic cloud previews failed solely on the existing EAS credit limit.
All source and visual assets are pushed at `9aa23ebf`; final release receipt/task completion are
local documentation. Physical/session/spoken accessibility proof remains distinct from the
verified simulator renders and signed distribution artifact.
