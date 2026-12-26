# Git worktrees

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Run `bun run worktree` once inside a new worktree. T3 Code (project setting) and Codex
(`.codex/environments/environment.toml`) run it when they create one. It:

1. Copies the ignored `.env*` files from the main checkout, except `.env.test*`.
2. Claims a slot and writes this worktree's ports, development database and test database.
3. Installs the worker's Lightpanda browser once, in the shared git directory, for all worktrees.
4. Installs dependencies and compiles the API spec.

It prints the assigned addresses. Running it again copies the env files afresh, dropping local edits
to them, and keeps the same slot. The main checkout is never changed. Then start this worktree's
database and sign-in with `bun run db:up`.

| | Main checkout | Worktree slot `n` | Set in |
| --- | --- | --- | --- |
| Web | 3001 | 20001 + 10`n` | `WEB_PORT`, `apps/web/.env.local` |
| API | `API_PORT` in `.env` | 20002 + 10`n` | `API_PORT`, root `.env` |
| Worker | `WORKER_PORT` in `.env` | 20003 + 10`n` | `WORKER_PORT`, root `.env` |
| Development database | 54322 | 20005 + 10`n` | `DATABASE_URL`, root `.env` |
| Sign-in | 54321 | 20006 + 10`n` | `SUPABASE_URL` in the root, web and mobile env files |
| Test database | 5433 | 20004 + 10`n` | `.env.test` in the root, `apps/api` and `apps/worker` |

Local URLs in the web and mobile env files move to the same ports. The slot is stored in the
worktree's git metadata, so removing the worktree frees it.

## Development database and sign-in

Development uses no hosted Supabase project, account or key. Each checkout, the main one included,
has its own Postgres and its own copy of Supabase Auth in containers, with its own data and queues.

| Command | What it does |
| --- | --- |
| `bun run db:up` | Starts them, applies new migrations and prints the sample account. Also points the env files here |
| `bun run db:down` | Stops them and keeps the data. `--delete` discards it |
| `bun run db:reset` | Discards the data and starts again |
| `bun run db:migrate` | Applies new migrations, after a pull or when you write one |

- The first `db:up` in the main checkout replaces hosted settings in its env files and leaves the old
  lines there as comments.
- Sign-in is by email and password. Google is off, and no email is sent: a new account works at once,
  and password reset cannot be finished.
- The worker takes jobs from this checkout's queue only. Its AI steps need a working
  `OPENROUTER_API_KEY`.
- Both ports are open to this computer only. The iOS simulator can reach them, a physical phone cannot.
- `db:migrate` warns when the database has migrations this branch does not, or an edited one. Use
  `db:reset` then.
- This is not the [test database](backend.md#disposable-database-gate), which tests empty.

## Still shared

- **Metro.** `bun run dev:mobile` still defaults to 8081; pass another `--port` to run two.
- **Docker memory.** Each database is a separate container. Run `bun run db:down` and
  `bun run db:test:down` when done. Before removing the worktree use `bun run db:down --delete`.

The worker exits at startup without Lightpanda; API and web run without it. Setup writes
`LIGHTPANDA_BINARY_PATH` to the worktree's `.env`, keeping a path the main `.env` already sets. The
main checkout needs its own install: see
[browser recovery](../content-extraction.md#lightpanda-browser-recovery).

A test command that names port 5433 explicitly is refused in a worktree, so it cannot truncate the
main checkout's database.
