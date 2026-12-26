# Design system history

> Context: **historical** — Dated records with their own proof limits. Not current rules. For those, read [the design guide](./guide/index.html).

Nothing here gives new authorization or says what is live now.

## Decisions

The 20 product decisions from the design-direction interview. Reopen one by adding a revision, not by
editing it.

| # | Question | Decision |
| --- | --- | --- |
| 1 | What should the product feel like? | A calm intelligent reading network. Not a productivity dashboard or a dopamine feed. |
| 2 | Who is the main user? | Curious professionals and creators with a backlog of essays, docs, papers, videos and threads. |
| 3 | How big is the social layer? | Visible but secondary. The centre stays on "worth reading". |
| 4 | What does AI feel like? | A quiet editorial layer: short summaries, grouping, explanations backed by sources. Not a chat assistant. |
| 5 | What is the main unit? | Home is a social feed. Library is saved links first, in time order, organised by AI into a tree. |
| 6 | What does ranking aim for? | Personal usefulness first, social proof second. |
| 7 | How does AI filing feel? | Editable. AI proposes, the user overrides without a fight. |
| 8 | Feed density? | Medium with strong hierarchy. |
| 9 | Thumbnails? | Supporting evidence. Text and summary lead; video may lead with its picture. |
| 10 | How strict for coding agents? | Strict tokens and component patterns, flexible page layout, one token source for both clients. |
| 11 | Playful branding? | Subtle brand, serious product. No space gradients or dolphin motifs in app chrome. |
| 12 | Type pairing? | A modern sans for operating, a literary serif for reading. |
| 13 | Accent colour? | Explore two: blue-cyan (Signal) and amber (Ember). |
| 14 | A third direction? | Near-monochrome (Graphite). |
| 15 | Dark mode? | First-class, light-led. |
| 16 | Shape? | Soft rectangles. Pills only for tags, avatars, segmented filters and the main action. |
| 17 | Cards or lists? | Borders and separators over raised cards. |
| 18 | Comments? | A compact action row and a conversation on demand. |
| 19 | Source trust? | Always visible, compact and open to inspection. |
| 20 | Loading? | Quiet staged progress inside a real row. No big spinners. |

On 2026-11-26 the user named current web as the reference for copying to other platforms. The
interview does not override current measurements or behaviour. Inspiration: Vercel (restraint), Linear
(density and keyboard), Craft (warmth and reading comfort).

## Revisions

| # | Revises | Revision |
| --- | --- | --- |
| R1 | Header capsule | A sidebar replaces the floating header capsule, which gave no sense of place and hid the AI-filed collections on one page. |
| R2 | 11 | A drawn brandmark replaces the dolphin emoji, which could not take a colour, size or dark mode. |
| R3 | 13 | Topic tags become hairline outlines. When everything was accent, nothing stood out. |
| R4 | 12 | Sentence case replaces uppercase micro-labels, with larger titles and reader text and serif optical sizes. |
| R5 | Pages | The signed-out pages are designed: a landing page using the product's own parts and a split sign-in screen. |
| R6 | 13 | Warm stone greys and a warm ink accent. The violet AI look, sparkles, glows and "AI filed" badges are removed. |
| R7 | R6 | Plum is the one accent on every client, with a separate `accent-fill` so dark-mode buttons stay readable. Chosen 2026-12-25 on real screens. |

The task-14 cleanup of December 2026 removed the eight old type roles and nine old colours; the 12
roles and current colours are in the guide.

## Brand choices

- October 19, 2026: an abstract teal dolphin with a violet orbit replaced the arc-and-point mark.
- October 20: the detailed mascot was rejected and the mark rebuilt as broad shapes; later the same day
  a brighter orbit, a guiding star and glow were restored.
- October 21: separate colours for light surfaces.
- October 24: "Plum shadow" gradient capsules on every placement, with white lettering in both themes.
- November 27: the navigation sheet took the identity kit's flat charcoal and white lockup, with sizes
  in `identity.navigation` tokens. See [placement proof](./navigation-identity/tasks.md).
- November 28: every web placement moved to the flat Gargantua v0 masters with live Inter names. The
  gradient capsules and old wordmark left the web. Native artwork was not changed by this.

The native star-field header (November 27) was chosen after an alpha-mask proposal was rejected as muddy
in light mode; its diagnostics are in `starfield-header/history`.

## Accessibility audit (D20, 2026-08-29)

Audited against `signal-revamp` at D19. It added the gate that
[rule ten](./guide/index.html#rules) relies on: contrast, semantics and reduced-motion tests in
`apps/web/__tests__/accessibility/`, the `lint-a11y.mjs` and `lint-tokens.mjs` scripts, the token
generator check, and `.github/workflows/accessibility.yml` on every pull request. The contrast test
reads `tokens.json`, not generated files. The a11y lint parses TypeScript, because focus rings often
arrive through `cva()` or a shared constant. Both gates were proved by breaking them on purpose.

Thirteen violations were found. Fixed: six colour values moved for 4.5:1; missing focus rings on the
save toast link, the suggestion link and the palette field (`focusRingWithin` was added); 32px hit areas
for the tag and toast close buttons without changing their size; still states for eight animations,
plus a global reduced-motion rule that shortens rather than removes animations so `animationend` still
fires.

**Accepted:** `border-strong` is below 3:1 (about 1.5 to 1.7:1). The controls it outlines are identified
by their own label or placeholder, so the border only reinforces. A field with no label and no
placeholder would break this argument.

**Open at that date, not rechecked:** no route-level loading on the saved page, shared save and profiles;
no `error.tsx` (since added); unused or vendored components; the token lint misses Tailwind palette
classes; nothing enforced the two voices.

**Not covered:** no browser runs in this gate; size is checked only where declared; screen readers are
checked through markup only; mobile gets the token half.

## Original Signal migration

Signal replaced the earlier look in five steps: tokens, primitives, shared patterns, pages (Library
first), then mobile tokens. The plan is in
[signal-revamp-plan.md](../plans/signal-revamp-plan.md). Do not run it again.

## Native web parity

A 2026-11-26 source-only reconciliation recorded web at `4c8d362`; see the
[reconciliation record](./reconciliation/tasks.md). Home, sidebar, the Save form and the saved detail
screen then moved to native.

**Wrap-up, 2026-11-27.** Merged into `main` by
[PR #266](https://github.com/pffreitas/cosmic-dolphin/pull/266), merge
`0eb3f751f9cf3c92663e93a187b138e28fb982a5`, head `859da8639a30abd9a6a923c528f6aa6479c8c190`.
TestFlight 1.0.0 (26), source `ff57248c88fbd4927720186499de302daaa331a7`, was processed and in the
internal Beta group; see its [receipt](./bookmark-detail-parity/testflight-evidence.json). Builds 24
and 25 are earlier receipts in [Home](./home-parity/sidebar-testflight-evidence.json) and
[Save](./save-parity/testflight-evidence.json).

**Acceptance was left open.** Still needed then:

1. Matched light and dark pictures at default and larger text of the final native saved detail and web
   page, including tables, code, images and comments.
2. Real simulator flows: Home, sidebar, save, saved detail actions, and account switching with a form or
   request open.
3. Physical device: session, share extension, sign-out, spoken VoiceOver and modal focus.

Device work was stopped by a repeated T3 `ALERT_NOT_FOUND` tool error, not by a known app fault. The
Home sheet could list hidden Home nodes in raw accessibility snapshots, so modal focus was not
certified. Comment reply, edit, delete and report were left out by the user's choice.

**Release notes from then.** The web Docker image failed until the two native fixtures were copied into
it; the fix was proved in a Linux image (`ae910e409ef6317e56dc4aba57c3255219df8710`). The first mobile
CI run failed because imports were timed inside a test; suites now load routes first, with no timeout
change. Old RNSVG and AsyncStorage targets needed `IPHONEOS_DEPLOYMENT_TARGET=15.1` as a build flag
under Xcode 27.2. EAS cloud quota ran out on November 27. Current build steps are in the
[release runbook](../runbooks/backend-and-testflight-release.md). A backup branch,
`backup/main-before-home-parity-wrap-20261127`, kept three unpublished documentation commits; private
receipts stayed outside Git under the release cache on the build Mac.
