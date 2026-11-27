# Cosmic Dolphin — Design System

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

**Adopted direction: Signal.** This directory is the specification for the UI revamp. It is written
to be read by coding agents as well as people: when implementing or refactoring a Cosmic Dolphin
interface, read this overview and the affected sections via [the task router](../README.md).

Product behaviour lives next door in [`docs/functional-spec/`](../functional-spec/). The revamp
touches both; neither document alone is enough to build a screen.

## Mobile scope and token overrides

For shipped mobile behavior and the approved Plum direction, read [Save + Today's 5](../specs/mobile-reading-app/2026-11-09-save-and-todays-5.md) before older mobile prototypes. Its scope supersedes their exploratory screen/ranking/capture behavior. This directory's Signal guidance remains the web reference and the shared semantic-token foundation.

Mobile colors come from `tokens.json` → `color.mobile.light/dark` overrides; the generator merges them into the native theme. Change the JSON and regenerate, never hand-edit either client's theme. Mobile work should preserve web colors unless its task explicitly changes the web direction. Serif-for-content, sans-for-controls and accessibility requirements remain shared.

Base `color.light/dark` values also flow into mobile wherever `color.mobile.light/dark` does not
override them. A web-only change is not automatically isolated from mobile. For either platform:
identify the canonical token and any aliases/overrides, inspect the generator's resolution, run
`bun run tokens`, then inspect **both** generated diffs against the requested scope. If the other
platform changes unexpectedly, resolve the scope/token design before proceeding; do not add an
override automatically. Run `bun run tokens:check` and affected platform/contrast checks.

## Reference map — read only what the task needs

| Document | What it settles |
| --- | --- |
| [decisions.md](./decisions.md) | Decision history and amendments. Read when proposing a design-direction change. |
| [foundations.md](./foundations.md) | Colour, type, shape, space, elevation, motion, accessibility, icons, imagery, voice. |
| [components.md](./components.md) | Primitives — button, input, tag, avatar, segmented control, skeleton, dialog, palette. |
| [patterns.md](./patterns.md) | The seven composite patterns that carry the product's identity. |
| [pages.md](./pages.md) | Route-by-route composition and required states. |
| [implementation.md](./implementation.md) | Current token/component workflow; original phased migration is archived. |
| [audit.md](./audit.md) | The accessibility gate: what enforces rule ten, what the D20 audit found, and the one accepted deviation. |

| Artifact | What it is |
| --- | --- |
| [tokens.json](./tokens.json) | Canonical Signal tokens. The source of truth for every value. |
| [tokens.css](./tokens.css) | Historical reference stylesheet. App output is generated directly; do not copy this snapshot. |
| `scripts/generate-tokens.mjs` | Compiles the JSON into `apps/web/app/tokens.css` and `apps/mobile/constants/theme.ts`. `bun run tokens` writes both; `bun run tokens:check` fails when either is stale. |
| [prototypes/index.html](./prototypes/index.html) | The visual reference. Open it beside the code. |

## Signal in one paragraph

Warm ink on stone greys (revision R6) — no blue, no violet; muted earth hues for people and sources. Inter for everything the user operates, Source Serif 4 — on its
optical-size axis — for everything the user evaluates. The signed-in app is a sidebar shell: a
256px sidebar holding the destinations, the Library and its collections, and a top bar
carrying one omnibox. Feed items are bordered panels and four-line rows; the Library is separator
rows. Machine-made content is not dressed as AI — it sits in plain bordered panels and always names its
sources. Social is present but secondary: one compact action row,
conversation on demand. Labels are sentence case; the accent is spent on action and selection, not
on topics. Light mode defines the brand; dark is a first-class translation, not an inversion.

## The rules that do not bend

Everything else in this directory elaborates on these.

1. **Two voices.** Serif for content being evaluated — bookmark titles, feed titles, detail titles,
   headings inside saved content, pull quotes. Sans for everything operable. Never a serif button,
   never a sans bookmark title.
2. **Semantic tokens only.** No hex, no `rgb()`, no px radius, no font stack in a component. Need a
   value that doesn't exist? Add it to `tokens.json`, run `bun run tokens` to regenerate both
   clients, document it in `foundations.md` — in that order.
3. **Borders, not elevation.** Shadows are for surfaces that genuinely float: dialogs, sheets,
   popovers, the command palette. The sidebar and top bar are separated by hairlines. Nothing in a feed or list may float.
4. **Shape is meaning.** 6px controls, 8px content surfaces, 12px on the app frame.
   Pills mark identity or a single decisive action: tags,
   avatars, segmented filters, the primary CTA.
5. **Restyle primitives, never fork them.** Radix plus `components/ui` is the single source. A screen
   does not get its own button.
6. **Four states, always.** Every list and every async surface ships loading, empty, error, and
   AI-processing. A pattern with fewer is incomplete.
7. **A pasted link gets a real row immediately**, with staged progress inside it. Never a full-screen
   spinner, never a blocking modal, never a fake percentage.
8. **Provenance is mandatory.** No AI output ships without naming its sources. `metadata.openGraph`
   and `sourceUrl` supply them, `cosmicBriefSummary` the summary, `cosmicTags` the tags,
   `collectionPath` the filing.
9. **AI filing is a suggestion.** Show the collection as a breadcrumb the user can change, and never
   auto-move a link the user has filed by hand.
10. **Accessibility is build-breaking, not polish.** 4.5:1 on all text in both modes, a visible focus
    ring on every interactive element, 32px targets (44px on touch), and `prefers-reduced-motion`
    honoured everywhere. Enforced, not asserted: `apps/web/__tests__/accessibility/` and
    `apps/web/scripts/lint-a11y.mjs`, both wired into CI. [audit.md](./audit.md) records what they
    check, what the audit found, and the one deviation that was accepted.

## Not the spec

`prototypes/alternates/` holds the token files for Ember and Graphite, the two directions that were
explored and not adopted. They are kept as a record of the exploration and are reachable through the
switcher in the prototype. Do not import them, and do not treat anything in the prototype's Ember or
Graphite modes as guidance.
