# Web identity and neutral header · 2026-11-28

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

**Current outcome:** all web logo components use the kit; web headers share the page ground.
**Active gate:** local web checks/render proof pass; source push and production deployment next.
**Next gate / owner:** production web delivery under the standing grant / release agent.
**Blocker:** none.

User: replace old logos everywhere on web and remove the web dark/rounded masthead in favor of
page-background headers. Native is explicitly out of scope. Start on main at `738681fd` with only
the preceding identity release task/receipt uncommitted; preserve them. Fresh fetch finds no
incoming commits. Shared brand components now use kit SVGs and live Inter Semibold, including
landing/header/auth/sidebar/footer/vignette placements. Web icons are rebuilt from the kit.
Legacy web rasters/capsules are retired and the generation path cannot recreate them.

The app toolbar keeps its 72px compact spacing but uses bg, straight corners and the regular
omnibox palette. The landing header is also neutral; the footer retains its existing dark
section ground. Native files and header assets remain unchanged. The plate generator now targets
native only; no new paid generation or native release is needed.

The first web test run exposed the standalone SSR harness's two React versions through
Next/Image. Fixed SVG masters now use native img sizing, with an explicit lint rationale;
this also avoids an unnecessary raster-optimization wrapper. The old landing dark-header
assertion is superseded by the user's new neutral-header requirement; footer/contrast checks stay.
The standalone preview builder reuses scoped brand CSS instead of Bun's CSS-path import fallback.

## Responsive and asset proof

Seven cases pass: compact app light/dark, desktop app, landing 320px/desktop, and auth light/dark.
Headers equal the page's resolved bg token and have zero bottom radius/background image. Visible
company-image sources are only the two kit masters. The first 320px landing check found the
full mark/name crowded account actions; header now uses the shared compact-on-mobile variant.
A whole-document load wait caught the landing media loading; wait for DOM/fonts and target
images instead, without extending timeouts. The first share capture preceded the hero image
decode; recaptured with the actual hero loaded. The new share-image URL also refreshes caches.

421 web tests pass; typecheck/lint pass, including the scoped SVG/CLI entry-point rationale.
The standalone landing preview builds from the actual components with the current CSS/assets.
Old public rasters are deleted, icon assets regenerated, and no native files changed. Existing
native starfield asset hash remains unchanged. No native release is part of this task.

Final production web build, typecheck and lint pass. 421 web tests pass. Web-only icon/asset generation
and the portable preview builder succeed. All task-owned servers/browser sessions are stopped.
Generated Next route-import churn restored. Native source/assets are byte-unchanged.
