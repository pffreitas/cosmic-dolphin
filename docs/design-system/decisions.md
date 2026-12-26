# Design System — Decision Record

> Context: **reference** — Scoped reference; read only for the affected task.

The 20 product decisions the Cosmic Dolphin design system is derived from, captured during the
design-direction interview. These are the *why* behind every rule in `README.md` and every token in
`tokens.json`. Revisit this file before proposing a change to the system — if a proposal contradicts a
decision here, the decision has to be reopened first.

| # | Question | Decision |
| --- | --- | --- |
| 1 | What should the product feel like? | **A calm intelligent reading network.** Not a productivity dashboard, not a dopamine feed. |
| 2 | Who is the primary user? | **Curious professionals and creators** with a backlog of essays, docs, papers, videos and threads. |
| 3 | How prominent is the social layer? | **Visible but secondary.** Likes, comments, shares and profiles are present; the emotional centre stays on "worth reading". |
| 4 | What does AI feel like? | **A quiet editorial layer.** Concise summaries, topic grouping, source-backed explanations. Not magic, not a chat assistant. |
| 5 | What is the primary unit? | **Two modes.** Home is an algorithmic social feed; Library is saved-link first, chronological, AI-organised into a tree. |
| 6 | What does feed ranking optimise for? | **Personal usefulness first**, social proof second. Never "most liked wins". |
| 7 | How does Library AI organisation feel? | **Editable filing.** AI proposes categories, tree placement, tags and clusters; the user overrides without a fight. |
| 8 | Feed density? | **Medium with strong hierarchy.** Scannable like YouTube, more contemplative. |
| 9 | How do thumbnails behave? | **Supporting evidence, not decoration.** Text and summary lead; video may lead with its thumbnail. |
| 10 | How strict is the system for coding agents? | **Strict tokens and component patterns, flexible page composition**, shipped as a shared token source both clients consume. |
| 11 | How much playful branding? | **Subtle brand, serious product.** "Cosmic" as a quiet metaphor for depth and connection — no space gradients, no dolphin motifs in app chrome. |
| 12 | Type pairing? | **Modern grotesk sans + literary serif.** Sans for operating the product, serif for evaluating content. |
| 13 | Accent colour? | **Two directions explored separately** — deep blue-cyan (Signal) and amber (Ember) — as distinct systems, not a token swap. |
| 14 | Third direction? | **Near-monochrome precision** (Graphite): mostly neutral, colour only for semantic state, AI provenance and social affordances. |
| 15 | Dark mode? | **First-class, light-led.** Brand defined in light, translated carefully to dark. |
| 16 | Shape language? | **Soft rectangles.** 8px content surfaces, 6px compact controls; pills reserved for tags, avatars, segmented filters and the primary CTA. |
| 17 | How are cards and lists framed? | **Subtle borders and separators over elevated cards.** Library is `divide-y` rows. Cards only for repeated feed posts, dialogs, AI callouts and grouped panels. |
| 18 | How do comments appear? | **Compact action row plus expandable conversation.** Never a full thread inline in the feed. |
| 19 | Source trust and provenance? | **Always visible, compact, inspectable.** Source domain, author/profile, saved/shared context, and an expandable "why this appeared". A system pattern, not one-off copy. |
| 20 | AI processing and loading states? | **Quiet staged progress.** A pasted link becomes a usable pending row immediately, then shows subtle "Extracting", "Summarising", "Filing" steps. No big spinners. |

## Current authority

As of 2026-11-26 the user designated current web as the source of truth for cross-platform
replication. The interview below is historical rationale, not authority to replace current web
measurements or behavior. See [parity.md](./parity.md).

## Revisions

Decisions are reopened here, never edited in place above. Each revision names what it changes and
why.

| # | Revises | Revision |
| --- | --- | --- |
| R1 | Header capsule (patterns) | **A sidebar app shell replaces the floating header capsule.** The capsule gave the product no persistent sense of place, and the AI-filed collections — the product's argument (decisions 5, 7) — lived inside one page. The sidebar makes every collection one click from every route; the top bar keeps the omnibox as the one primary action. |
| R2 | 11 | **A drawn brandmark replaces the 🐬 emoji.** Still a quiet metaphor and still no dolphin in the chrome — an arc over a point of light on an accent tile. The emoji could not take the accent, a size, or dark mode, and rendered differently on every platform. |
| R3 | 13 (accent budget) | **Topic tags are hairline outlines, not accent fills.** With every tag, link, CTA and unread dot in the same blue, nothing stood out. The accent is spent on action, selection, links and unread state. |
| R4 | 12 | **Sentence case replaces uppercase micro-labels**, and the type scale gains presence: a 44px detail title, an 18px reader, a 28px page title, Source Serif's optical sizes, Inter's character variants. Hierarchy from weight, size and colour rather than letter-spacing. |
| R6 | 13, Foundations · Colour | **Ink on stone; the AI layer is retired.** Neutrals move from blue-tinted slate to warm stone greys, and the accent from blue-cyan to warm ink. The violet AI material, sparkle icons, glows and "AI filed" badges are removed: machine-made content should not announce itself as AI. Provenance (rule 8) still names every source. Colour is kept for identity (earth hues on initials and source letters) and state. |
| R5 | Pages · Auth, `/` | **The signed-out surfaces are designed, not placeholders**: a four-beat landing page illustrated with the product's own components, and a split-screen auth layout. They are how the product is first met. |
| R7 | R6 (accent), Mobile plum override | **Plum is the one accent, on every client.** Web used ink and mobile used plum, so the product had two identities, and an ink link or button barely differed from text. Chosen 2026-12-25 after comparing ink, plum and a third option on real screens. Fills get their own token, `accent-fill`: the dark-mode button becomes a deeper plum with light text instead of a pale one with dark text. Neutrals, identity hues and the retired AI layer stay as in R6. |

## Inspiration set

Vercel (precision, restraint, hairlines), Linear (product density, keyboard-first, confident
accent), Craft.do (warmth, paper, reading comfort). Cosmic Dolphin takes the discipline of the
first two and the reading temperature of the third.

### October 19, 2026 — shared dolphin identity

By explicit user direction, the abstract teal dolphin with a single violet orbit replaces
the arc-and-point mark in brand placements across mobile and web. Both themes share one
transparent master, with open negative space. Headers retain live Inter lettering and
theme foreground colors; app icons and splash artwork use platform-specific exports.

### October 20, 2026 — rebuild the logo from first principles

The user rejected the detailed mascot and requested a fresh identity. The replacement
is an abstract teal dolphin silhouette with one violet orbital sweep: broad shapes,
open negative space, and minimal detail for recognition in small icons and headers.
Both themes and every placement derive from the same transparent master.

### October 20, 2026 — restore the cosmic character

At the user’s request, the abstract silhouette gains a luminous violet orbit,
a four-point guiding star, and controlled teal/violet glow. The same transparent
master continues to supply all placements in both themes.

### October 21, 2026 — a palette designed for white surfaces

The shape is retained by user direction. Light-theme assets use midnight indigo,
blue-teal, and amethyst with restrained lavender light; dark-theme assets retain
the original teal and luminous violet effects. Headers select the app theme;
native launch resources select system appearance.

### October 24, 2026 — Plum shadow capsules across every placement

The user selected the Plum shadow gradient capsule for all platforms and placements.
This replaces the per-theme recoloring. The same teal/violet artwork and white
wordmark sit on a purple-black gradient in both themes. Compact placements use a
gradient tile; launch uses a larger plaque; launcher and adaptive icon backgrounds
use the same finish. Brand colors are canonical design tokens.
