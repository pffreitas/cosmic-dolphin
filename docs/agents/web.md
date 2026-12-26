# Web task path

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Next.js App Router lives in `apps/web/app`; primitives and patterns in `apps/web/components`.
Use workspace manifests for versions (currently Next.js 16), not old planning documents.
Dev runs on port `3001`, or `WEB_PORT` in [a worktree](worktrees.md); public configuration is in `apps/web/.env.local`.
To look at signed-in screens without an account, run `bun run sample:web`.

For any interface work read [the design guide](../design-system/guide/index.html) first, then its
section for the part you are changing. The guide is the only design authority; [design overview](../design-system/README.md) lists the other records. Read the matching [functional chapter](../functional-spec/README.md) for behavior.
For marketing, read [product positioning](../../PRODUCT.md) and the Landing section of
[pages](../design-system/pages.md). Read [history](../design-system/history.md) only when changing an established decision.

Use existing Radix primitives and semantic tokens, not screen-specific replacements. Change
`docs/design-system/tokens.json`, then `bun run tokens` and `bun run tokens:check`.
Web and mobile share one palette, so a color change reaches both: follow
[the cross-platform token procedure](../design-system/README.md#mobile-scope-and-token-overrides) and
inspect both generated diffs. After changing a documented component or token run
`bun run design:guide` from the root; Vitest fails while the guide's examples are stale.
Serif for content; sans for controls.

Lists/async surfaces require loading, empty, error and processing states. Keep keyboard focus,
contrast, touch targets and reduced motion. Public cards use public-slug contracts, never owner caches.
For account-sensitive changes follow [regression triggers](regressions.md).

From `apps/web`: `bun run typecheck`, `bun run lint`, `bun run test -- <pattern>`.
Lint includes token, accessibility and generated-token checks. Run broader suites for affected
shared primitives; build/generate API inputs first on a fresh checkout. See [verification](verification.md).
