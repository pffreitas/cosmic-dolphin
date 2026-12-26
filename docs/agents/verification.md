# Verification coverage

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Use Bun from the repository root unless a row names another working directory.
Read workspace manifests and workflow files when changing their commands; they are executable truth.

| Check | Coverage / setup / side effects |
| --- | --- |
| `bun run docs:check` | Dependency-free documentation metadata, routing, links, declared code/command references and task-table structure. Discovers TS workspace script/config presence; does not execute compilers or prove prose/evidence true. No external services. |
| `bun run docs:test` | Positive/negative parser and real-repository fixtures, including environment drift, workspace discovery, generated README and task-state boundaries; no external services. |
| `bun run components:check` | Compares `docs/design-system/components.json` with the component files on web and mobile and with components.md. Fails when a screen draws its own control and is not a listed exception. No dependencies or services. `bun run components:test` tests the check. |
| `node scripts/wait-for-backend.mjs` | The web deploy runs this before it publishes. Waits up to 45 minutes until the live API, named by `NEXT_PUBLIC_API_URL`, is healthy and includes the last commit that redeploys the backend. Reads the public `/health` address and git history only. Test: `node --test scripts/__tests__/wait-for-backend.test.mjs`. |
| `bun run sample:api` / `sample:web` / `sample:mobile` | Opens the apps on made-up data with no account, database or network. A stand-in for the API and for sign-in on `127.0.0.1:9780`; any email and password work. It can show an empty library, an error or a slow answer (see the top of `scripts/sample-api.mjs`). Good for looking at screens. It is not the API, so passing against it says nothing about the backend. `bun run sample:test` tests it. |
| `bun run apispec` | TypeSpec compile → generator → client build. Requires Java; writes generated client source/build output. Required for TypeSpec/template changes. |
| `bun run typecheck` | Turbo runs explicit scripts for shared, API, worker, web, mobile and api-client. Builds dependency workspaces first; does not typecheck tests excluded by each tsconfig or TypeSpec itself. Before this context cleanup only web exposed this script. |
| `bun run build` | Workspace build tasks; native signed apps are not produced. |
| `bun run test` | All workspace test tasks; requires generated contracts and an owned disposable DB for backend tests. Not the serial backend release gate. |
| `bun run test:db` | Starts and resets this checkout's test database, then runs shared/API/worker suites serially. `backend-tests.yml` does the same on backend pull requests and before a deploy. Ownership and single-suite commands are in [backend guidance](backend.md). |
| `bun run db:up` | Starts this checkout's [development database and sign-in](worktrees.md#development-database-and-sign-in) in local containers and keeps their data. No hosted service. A pull request that changes migrations runs it on a fresh checkout (`local-database.yml`). |
| `bun run lint` | Available workspace lint tasks; **worker lint uses `--fix` and mutates files**. For read-only worker lint use `bun x eslint "src/**/*.ts"` from `apps/worker`. Shared/client have no lint script. |
| `bun run tokens:check` | Checks canonical JSON against both client themes and the generated reference stylesheet. `bun run tokens` writes them. |
| Mobile | From `apps/mobile`: `bun x tsc --noEmit`, `bun run lint`, `bun run test -- --runInBand`. Native changes need affected native build/runtime proofs too. |
| Web | From `apps/web`: `bun run typecheck`, `bun run lint`, `bun run test -- <pattern>`. Vitest; lint includes tokens and accessibility. |

## Fresh checkout

In a linked worktree run `bun run worktree`, which covers the install and spec compile below.

Install the pinned Bun dependencies with `bun install --frozen-lockfile`; root postinstall may
mask a failed client build. Explicitly compile/build inputs before relying on checks:

```bash
bun run apispec:compile
bun run apispec:build
bun run --cwd packages/shared build
bun run typecheck
```

Use the full `bun run apispec` pipeline after contract/template changes or when client source is
missing. No hosted credentials are required for documentation checks or compile-only checks.
For backend tests use [the disposable database instructions](backend.md#disposable-database-gate).
For deployment/image/native signing gates use [the release runbook](../runbooks/backend-and-testflight-release.md).
Passing local checks does not establish live deployment or TestFlight availability.
