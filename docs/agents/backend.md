# Backend task path

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Read this for API, shared services, workers and database changes; then inspect the relevant code.
API listens on `PORT` (default `3000`) in `apps/api/src/index.ts`, not `API_PORT`.
The API and worker dev scripts load root `.env`. Never print its secrets.

## Contract and generation

Start endpoint changes in `packages/apispec/*.tsp`; `bun run apispec` compiles TypeSpec,
generates `packages/api-client/src` using maintained templates and builds the client.
Java is needed for the OpenAPI generator. Never hand-edit generated output.
Root `postinstall` catches client-build failure: successful install is not generation/build proof.
Fresh contract tests read ignored compiled OpenAPI, so run `bun run apispec:compile` even if TypeSpec did not change.

## Architecture

Fastify routes: `apps/api/src/routes`. Kysely schema/repositories and AI services:
`packages/shared/src`. NestJS consumers: `apps/worker/src/queue`. Jobs use pgmq through
`packages/shared/src/repositories/pgmq.repository.ts` and the database connection.
Older task descriptions of pgmq Supabase RPC transport predate package 2; inspect current code.
A separately used Supabase SDK still needs its own isolated configuration in fixtures.

[Extraction behavior](../content-extraction.md) applies to scraping/transcription work.
The [pipeline plan](../plans/2026-11-15-save-pipeline-backend.md) is a historical baseline and
multi-package roadmap: [package 1](../plans/2026-11-15-save-pipeline-backend/tasks.md) and
[package 2](../plans/2026-11-15-save-pipeline-backend/tasks-2.md) are merged in this checkout.
Packages 3–5 require their own task scope; do not execute old findings as new instructions.

## Disposable database gate

Tests use one `supabase/postgres:15.19.0.004` container, not full `supabase start`.
It includes pgvector, pgroonga and `auth`. The reset script applies unmodified migrations and
creates `__test_database_marker`; tests truncate all public tables. Never use data worth keeping.
Coordinate ownership before starting/resetting; do not overlap shared/API/worker suites or native/API fixtures.

```bash
bun run apispec:compile
COMPOSE_PROJECT_NAME=cosmic-dolphin bun run db:test:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres NODE_ENV=test COMPOSE_PROJECT_NAME=cosmic-dolphin bun run db:test:reset
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres NODE_ENV=test COMPOSE_PROJECT_NAME=cosmic-dolphin bun run test:backend -- --env-mode=loose --concurrency=1
```

Ensure workspace dependencies are built first ([verification](verification.md)). `test:db` is a
convenience wrapper without this explicit environment/serialization. Tear down only your unused
owned database with `COMPOSE_PROJECT_NAME=cosmic-dolphin bun run db:test:down`; this discards it.
For a single API/worker suite use `bun test <file>` from that app; shared uses
`bun run test -- --runInBand --testPathPatterns=<pattern>` from `packages/shared`, with the same local environment.

Production `db:migrate` is unpinned and targets the linked project. Use the authorized workflow's
tested pin and [release runbook](../runbooks/backend-and-testflight-release.md) for production.
