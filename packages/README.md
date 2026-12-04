# Workspace packages

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

| Package | Purpose | Entry point |
| --- | --- | --- |
| `apispec` | TypeSpec contract and generator templates | [Contract guidance](../docs/agents/backend.md#contract-and-generation) |
| `api-client` | Generated fetch client consumed by web/mobile | [Client guide](api-client/README.md) |
| `shared` | Kysely schema/repositories, AI services, pgmq access; backend-only | [Shared tests](shared/README.md) |

API and worker live under `apps/`, not `packages/`. Jobs use PostgreSQL pgmq; Redis/BullMQ and
npm setup in the former README were obsolete. Use Bun and root workspace scripts.
[Task router](../docs/README.md) · [Backend setup](../docs/agents/backend.md) · [Verification](../docs/agents/verification.md).
