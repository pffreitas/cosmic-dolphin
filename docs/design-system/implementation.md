# Design implementation workflow

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Signal's migration is implemented in this checkout. Do not repeat its old phased setup.
For a new web/mobile change use [the task router](../README.md), the current feature spec and
only the affected foundation/component/pattern/page sections.

1. Edit `tokens.json` for semantic values, then run `bun run tokens` and `bun run tokens:check`.
   The generator writes both clients; do not copy `docs/design-system/tokens.css` into the app.
2. Reuse maintained web primitives in `apps/web/components/ui` or existing mobile primitives.
3. Preserve loading, empty, error and processing states, content/control typography and accessibility.
4. Run the relevant platform checks in [verification](../agents/verification.md). Native and release
   proof is additional only when that scope is affected or explicitly required.

[The original migration recipe](implementation-history.md) records the starting state and phased
plan. It is historical, including its old mobile-parity exclusion. [The mobile feature map](../README.md#mobile-feature-map)
contains the later approved scope. [Audit](audit.md) is dated evidence with explicit coverage limits.

## Definition of done

Preserve semantic tokens, serif content/sans controls, required async states, contrast in both
modes, keyboard focus, touch targets and reduced motion. Run relevant platform checks; remove
replaced components rather than leaving competing implementations. The [dated audit](audit.md)
records machine-checked coverage and remaining manual checks.
