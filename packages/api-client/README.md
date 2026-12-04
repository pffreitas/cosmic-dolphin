# @cosmic-dolphin/api-client

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

The maintained workspace wrapper lives here; `src/` is generated from `packages/apispec`.
Web and mobile import this workspace package. Do not publish or install a separate npm package
as a normal repository development step.

Change contracts in TypeSpec or maintained templates in `packages/apispec/templates`, then run
`bun run apispec` from the repository root. Never patch generated source or build output by hand.
Build an existing generated client with `bun run apispec:build`. Root postinstall can mask failures;
explicit generation/build is required proof. Java is required for full generation.

The root package metadata is maintained; the generator writes only `src/`. Its README is supplied
by the maintained `README.mustache` template. Model/API Markdown under `src/docs/` is generated
reference, not repository setup instructions. Look up only the model or endpoint needed.

[Contract path](../../docs/agents/backend.md#contract-and-generation) · [Verification](../../docs/agents/verification.md).
