# Repository guidance for coding agents

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Bun/Turborepo monorepo: `apps/api` (Fastify), `apps/worker` (NestJS), `apps/web`
(Next.js), `apps/mobile` (Expo). `CLAUDE.md` points here; keep shared instructions here.

## Start with the task

1. Record branch, base SHA and dirty state. Preserve existing work, environment files and hooks.
2. Use [the documentation router](docs/README.md) to select only the relevant reading path.
   Read the current task summary and approved feature requirements before changing behavior.
   Do not load every spec, prototype or historical ledger. Stop reading when scope, constraints,
   code entry points and verification are clear; inspect more only to resolve a concrete question.
   For native web-parity continuations, read [the dated handoff](docs/design-system/native-parity-handoff.md)
   and the affected current feature record. Keep render proof separate from binary-release evidence.
3. Check assertions against this checkout. Current user instructions govern scope and authorization;
   old plans and historical grants do not authorize new work. Check live remote state when resuming delivery.
4. Keep current task state separate from history: outcome, next action, owner, blocker, candidate,
   evidence and remaining proof. [Execution and handoff protocol](docs/agents/execution.md).

## Universal constraints

- Use Bun for dependencies and scripts. Tested version is `packageManager` in `package.json`.
- API changes start in `packages/apispec/*.tsp`; run `bun run apispec` to compile,
  generate and build. Never hand-edit generated `packages/api-client/src` or client build output.
- Clients use `@cosmic-dolphin/api-client`; `packages/shared` is backend-only.
  AI calls belong in shared services; jobs use existing pgmq queues, not another broker.
- Tests truncate the disposable database. Never target hosted/business data. Coordinate database
  ownership; run shared/API/worker suites serially, without native or API fixtures using it.
  SQL and Supabase transport configuration are separate. [Backend checks](docs/agents/backend.md).
- Maintain committed native projects in place. Never run `expo prebuild --clean`.
  Preserve extensions, entitlements, fonts and test targets. [Mobile guidance](docs/agents/mobile.md).
- Always build the mobile app locally and deliver it through TestFlight. Never start an EAS cloud
  build, directly or through `deploy-mobile.yml`, unless the user asks for one: CI builds are paused.
  [Build and submit](docs/runbooks/backend-and-testflight-release.md#build-ios-locally-and-submit-it-once).
- **Any UI work, web or mobile: read [the design guide](docs/design-system/guide/index.html) before
  writing code.** Use its tokens, type roles and shared components, cover every state, and check the
  result against its "What gets a change sent back" and "Done means" lists. A new part joins the guide in the same change.
- UI values come from `docs/design-system/tokens.json`, shared by web and mobile. After changing a token
  or documented component run `bun run design:guide`; never hand-edit generated themes or examples.
- Reproduce failures before changing timeouts/assertions. Run relevant checks after changes;
  broaden only for required gates, new failures or unresolved concerns. [Regression triggers](docs/agents/regressions.md).
- Never stop, resize or reset shared infrastructure to optimize a build. Inventory Docker resources
  first; create and clean up only task-owned resources. [Release runbook](docs/runbooks/backend-and-testflight-release.md).

## Commands and entry points

| Need | Command / source |
| --- | --- |
| API + worker + web | `bun run dev:fullstack` |
| API + worker | `bun run dev:backend` |
| Mobile dev server | `bun run dev:mobile` |
| iOS build for TestFlight | Local `eas build --local`, then `eas submit`. [Steps](docs/runbooks/backend-and-testflight-release.md#build-ios-locally-and-submit-it-once) |
| Compile all TypeScript workspaces | `bun run typecheck` (builds workspace dependencies first; see verification guide) |
| Documentation consistency | `bun run docs:check` |
| All build / test / lint tasks | `bun run build` / `bun run test` / `bun run lint` (not a substitute for scoped setup) |
| Exact verification coverage and side effects | [Verification guide](docs/agents/verification.md) |
| API port and environment | `apps/api/src/config/environment.ts`: `API_PORT`, default `3001`; root `.env` |
| Set up a git worktree | `bun run worktree`: env files, own ports and databases, install. [Worktrees](docs/agents/worktrees.md) |
| Run the apps | `bun run db:up` first: local database and sign-in, never a hosted Supabase project. [Details](docs/agents/worktrees.md#development-database-and-sign-in) |
| Web dev port / environment | `apps/web/package.json`: `WEB_PORT`, default `3001`; `apps/web/.env.local` |
| Mobile public environment | [Mobile README](apps/mobile/README.md) |

For release work, read the release runbook, preserve one bounded review ledger and verify live
head/base/checks/reviews before an authorized merge. Use T3 PR linking/watch tools when available;
stop watches before handback. Delegate only when the user or the current task explicitly requests it.
Report merge, backend deployment, build, submission, Apple processing and beta-group assignment
separately. A scheduling job, fixture, simulator or signed-capability check proves only its own stage.
