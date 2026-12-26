# Git worktrees

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Run `bun run worktree` once inside a new worktree. T3 Code (project setting) and Codex
(`.codex/environments/environment.toml`) run it when they create one. It:

1. Copies the ignored `.env*` files from the main checkout, except `.env.test*`.
2. Claims a slot and writes this worktree's ports and test database.
3. Installs the worker's Lightpanda browser once, in the shared git directory, for all worktrees.
4. Installs dependencies and compiles the API spec.

It prints the assigned addresses. Running it again copies the env files afresh, dropping local edits
to them, and keeps the same slot. The main checkout is never changed.

| | Main checkout | Worktree slot `n` | Set in |
| --- | --- | --- | --- |
| Web | 3001 | 20001 + 10`n` | `WEB_PORT`, `apps/web/.env.local` |
| API | `API_PORT` in `.env` | 20002 + 10`n` | `API_PORT`, root `.env` |
| Worker | `WORKER_PORT` in `.env` | 20003 + 10`n` | `WORKER_PORT`, root `.env` |
| Test database | 5433 | 20004 + 10`n` | `.env.test` in the root, `apps/api` and `apps/worker` |

Local URLs in the web and mobile env files move to the same ports. The slot is stored in the
worktree's git metadata, so removing the worktree frees it.

## Still shared

- **Hosted Supabase.** All checkouts use the one project in the main `.env`: same data, same queues.
  The worker's queue and digest scheduler are therefore off in worktrees, and a save made there waits
  for a worker running elsewhere. To run jobs with this branch's code, set `QUEUE_AUTO_START=true` in
  the worktree's `.env` and stop other workers first; it will also take jobs queued by other checkouts.
- **Sign-in redirects.** OAuth returns to a worktree's port only if the Supabase project's redirect
  allow-list covers it, for example `http://localhost:*/**`.
- **Metro.** `bun run dev:mobile` still defaults to 8081; pass another `--port` to run two.
- **Docker memory.** Each test database is a separate container held in RAM. Run
  `bun run db:test:down` when done, and before removing the worktree.

The worker exits at startup without Lightpanda; API and web run without it. Setup writes
`LIGHTPANDA_BINARY_PATH` to the worktree's `.env`, keeping a path the main `.env` already sets. The
main checkout needs its own install: see
[browser recovery](../content-extraction.md#lightpanda-browser-recovery).

A test command that names port 5433 explicitly is refused in a worktree, so it cannot truncate the
main checkout's database.
