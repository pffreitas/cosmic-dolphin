# Maintaining agent context

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

`AGENTS.md` holds universal constraints and routes. `docs/README.md` routes tasks. Domain guides
own reusable details; feature specs own requirements; task summaries own execution state.
History owns chronology. Do not copy one owner's content into the others.

## Lifecycle and authority

Every maintained Markdown document is registered in `docs/context-map.json` and displays a
context banner. `active` is maintained operational guidance/current task state; `reference` is
scoped requirements or dated evidence; `historical` is an old baseline/ledger/recipe;
`exploratory` is an unadopted proposal. A label never grants execution permission.

- Register new documents and update the router when their requirements amend an existing feature.
  Declare code and script references in the context map for maintained task-entry documents.
- Read only the selected path. Do not load generated API/model docs or historical transcripts by default.
- Current user scope governs authorization; later approved requirements override only their named scope.
  Source/contracts/migrations establish what exists, not an old spec's `new`/`exists` labels.
- Keep one compact current task summary (target: under 6 KB) with dated candidate, approval,
  implementation/review/merge/deploy distinctions, owner, next action, blocker and evidence links.
  Start from [the task template](task-template.md); use [the protocol](execution.md) by reference.
- Preserve acceptance criteria, grants, review rounds, failures and proof limits in a sibling
  `*-history.md`. Existing git history preserves exact original workflow variants. Mark unresolved
  evidence explicitly; never reconstruct a passed test from a merge or fill missing approval metadata.
- Keep sanitized outcomes, run/PR links and source hashes in the task summary. Private raw receipts
  stay outside git. Historical `/tmp` locations are not durable dependencies or current proof.
- Keep broad specifications as requirements references. Mark their baseline; do not reinterpret old
  implementation instructions as pending tasks. Later amendments belong in the router.

## Checks and limits

Run `bun run docs:check` and `bun run docs:test`. The dependency-free checker validates lifecycle
coverage/banners, local Markdown targets/heading anchors, declared code paths and Bun script names,
active-to-superseded links, summary size and task-table requirements. Task records need a valid
observation date, source SHA (or explicit unassigned reason before implementation), named
person/task role with responsibility, and separate implementation/merge/deployment/acceptance
states with reasons. Completed implementation requires a source SHA. These are structural checks,
not verification of the identity, owner authority, evidence or truth of the claims. A dedicated PR workflow
runs both without install, database or credentials.

The context map declares known critical environment/coverage facts too: the checker compares
API port and mobile environment guidance with source. Typecheck coverage is discovered from root
`package.json` workspace patterns and git's tracked/unignored inventory: a workspace with
`tsconfig.json` or `.ts`/`.tsx`/`.mts`/`.cts` source (excluding declarations) requires a tsconfig
and a nonempty typecheck script. TypeSpec-only workspaces stay separate. Literal paths, `*`
and `**` segments are supported; unsupported patterns fail explicitly. Any exception belongs in
`typecheckExceptions` with a specific reason; stale exceptions fail. There is no hand-maintained
coverage list. This proves script/config presence, **not that an arbitrary script typechecks**;
actual compiler runs and the verification guide establish execution coverage. Ignored-only projects
and nonstandard source/config layouts need explicit policy review rather than implicit coverage.

Repository-level fixtures run the real `checkRepository` entry point in temporary Git repositories,
without dependencies/network/data. They mutate environment guidance, workspace coverage and generated
README inputs as well as testing valid cases. The PR workflow triggers on TypeScript/config changes
so a new typed source cannot silently miss these checks. Generated client reference must use the maintained README template;
its source docs are excluded from context loading and lifecycle inventory.

These checks do not prove arbitrary prose correct, current production state, test success or
complete dependency/runtime coverage. Add a focused assertion when a new drift class matters;
avoid brittle validation of every code example or historical command. Historical files retain
old imperatives intentionally and are never checked as active execution state.

## Initial cleanup provenance

Started on branch `agent-context-optimization`, clean at
`671e2781e2f685804bf33bb06422bd1b92b05154` on 2026-11-27. User requested the context audit's
recommendations implemented and an isolated coding-agent evaluation. This scope does not include
shipping old features, deploying, reopening PRs or completing their pending physical/live proofs.
