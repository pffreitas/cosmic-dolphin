# 🐬 Cosmic Dolphin

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

A full-stack TypeScript monorepo featuring a Next.js webapp, React Native mobile app, Fastify REST API, and NestJS background worker with AI integration capabilities.

For coding tasks start with [AGENTS.md](AGENTS.md) and the [documentation router](docs/README.md).

## 🏗️ Monorepo Structure

```
cosmic-dolphin/
├── apps/
│   ├── api/                 # Fastify REST API (Port 3000)
│   ├── web/                 # Next.js Webapp (Port 3001)
│   ├── worker/              # NestJS Background Worker
│   └── mobile/              # React Native Mobile App (Expo)
├── packages/
│   ├── api-client/          # Generated OpenAPI TypeScript client
│   ├── apispec/             # TypeSpec API definitions
│   └── shared/              # Shared backend utilities
├── supabase/                # Database migrations
├── .do/                     # DigitalOcean deployment configs
├── .github/workflows/       # CI/CD pipelines
├── turbo.json               # Turborepo configuration
└── package.json             # Root workspace configuration
```

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              CLIENTS                                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│    ┌──────────────┐              ┌──────────────┐                       │
│    │   apps/web   │              │ apps/mobile  │                       │
│    │   (Next.js)  │              │ (React Native)│                      │
│    └──────┬───────┘              └──────┬───────┘                       │
│           │                             │                                │
│           └──────────┬──────────────────┘                               │
│                      │                                                   │
│                      ▼                                                   │
│           ┌──────────────────┐                                          │
│           │ packages/        │                                          │
│           │ api-client       │  ← Generated from packages/apispec       │
│           └────────┬─────────┘                                          │
│                    │                                                     │
└────────────────────┼─────────────────────────────────────────────────────┘
                     │
┌────────────────────┼─────────────────────────────────────────────────────┐
│                    ▼              BACKEND                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│    ┌──────────────┐         ┌──────────────┐                            │
│    │  apps/api    │         │ apps/worker  │                            │
│    │  (Fastify)   │         │  (NestJS)    │                            │
│    └──────┬───────┘         └──────┬───────┘                            │
│           │                        │                                     │
│           └────────┬───────────────┘                                    │
│                    │                                                     │
│                    ▼                                                     │
│           ┌──────────────────┐                                          │
│           │ packages/shared  │                                          │
│           └────────┬─────────┘                                          │
│                    │                                                     │
│                    ▼                                                     │
│    ┌───────────────────────────────────────┐                            │
│    │  PostgreSQL + pgvector + pgmq         │                            │
│    │  (Supabase)                           │                            │
│    └───────────────────────────────────────┘                            │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites

```bash
# Required
bun >= 1.0.0
node >= 22.0.0
docker & docker-compose

# For API client generation
java >= 17  # Required for OpenAPI Generator
```

### Initial Setup

```bash
# Clone the repository
git clone <repository-url>
cd cosmic-dolphin

# Install dependencies; explicitly build/generate the API client when needed
bun install

# Optional full local Supabase for app auth/RPC (tests use a separate Postgres)
bunx supabase@2.122.1 start

# Start development (see scenarios below)
bun run dev:fullstack
```

In a linked git worktree, run `bun run worktree` instead of `bun install`. It copies the env files and
assigns the worktree its own ports and test database. See [worktrees](docs/agents/worktrees.md).

---

## 🔧 Development Workflow

### Development Scenarios

Turborepo allows running any combination of apps in parallel using filters.

#### Scenario 1: Webapp Development

Run **API + Worker + Web** for full-stack web development:

```bash
# Option A: Single command
bun run dev:fullstack

# Option B: Separate terminals for more control
# Terminal 1: Backend
bun run dev:backend

# Terminal 2: Web
bun run dev:web
```

#### Scenario 2: Mobile App Development

Run **API + Worker + Mobile** for full-stack mobile development:

```bash
# Start backend + mobile
bun run dev:fullstack:mobile

# Or with Expo in a separate terminal
bun run dev:backend
cd apps/mobile && bun run start
```

#### Scenario 3: Backend-Only Development

Run **API + Worker** for API development and testing:

```bash
bun run dev:backend
```

#### Scenario 4: Frontend-Only Development

Run against a remote/staging API (no local backend):

```bash
# Configure apps/web/.env.local to point to staging API
# NEXT_PUBLIC_API_URL=https://api.staging.cosmic-dolphin.com

bun run dev:web
```

### What Happens During Development

When you run `bun run dev:fullstack`, Turborepo:

1. Builds dependencies in correct order (`packages/apispec` → `packages/api-client` → apps)
2. Starts all services in parallel
3. Shows prefixed output so you know which service logged what

```
@cosmic-dolphin/api:dev: Fastify listening on http://localhost:3000
@cosmic-dolphin/worker:dev: NestJS worker started
@cosmic-dolphin/web:dev: Next.js ready on http://localhost:3001
```

### Updating the API Contract

When you modify the API specification:

```bash
# 1. Edit TypeSpec definitions
code packages/apispec/bookmarks.tsp

# 2. Regenerate the client
bun run apispec

# 3. TypeScript will show errors in web/mobile if types changed
#    Fix the errors and continue development
```

---

## 📜 Available Scripts

### Root Commands

| Command | Description |
|---------|-------------|
| `bun run dev` | Start all apps in development mode |
| `bun run dev:backend` | Start API + Worker only |
| `bun run dev:web` | Start Web app only |
| `bun run dev:mobile` | Start Mobile app only |
| `bun run dev:fullstack` | Start API + Worker + Web |
| `bun run dev:fullstack:mobile` | Start API + Worker + Mobile |
| `bun run build` | Build all packages and apps |
| `bun run test` | Run all tests |
| `bun run lint` | Lint all packages |
| `bun run typecheck` | Type-check all six TypeScript workspaces; builds dependencies first |
| `bun run docs:check` | Check documentation lifecycle, routes, commands and code references |
| `bun run apispec` | Regenerate API client from TypeSpec |

### Database Commands

| Command | Description |
|---------|-------------|
| `bun run db:migrate` | Push migrations to the linked production Supabase project |
| `bun run db:test:up` | Start the disposable local test Postgres (port 5433; own port in a worktree) |
| `bun run db:test:reset` | Reapply all migrations to the local test database |
| `bun run db:test:down` | Stop and discard the local test database |
| `bun run test:db` | Start, migrate, and run all backend tests |

### Build Commands

| Command | Description |
|---------|-------------|
| `bun run build` | Build everything |
| `bun run build:web` | Build web app only |
| `bun run build:api` | Build API only |
| `bun run build:worker` | Build worker only |

---

## 📦 Package Dependencies

### Dependency Graph

```
packages/apispec (TypeSpec definitions)
       │
       │ generates
       ▼
packages/api-client (@cosmic-dolphin/api-client)
       │
       ├────────────────┬────────────────┐
       ▼                ▼                ▼
   apps/web        apps/mobile      (future clients)


packages/shared (@cosmic-dolphin/shared)
       │
       ├────────────────┐
       ▼                ▼
   apps/api        apps/worker
```

### Package Descriptions

| Package | Name | Description |
|---------|------|-------------|
| `packages/apispec` | `@cosmic-dolphin/apispec` | TypeSpec API definitions (source of truth) |
| `packages/api-client` | `@cosmic-dolphin/api-client` | Generated TypeScript client for API |
| `packages/shared` | `@cosmic-dolphin/shared` | Shared backend utilities, types, services |
| `apps/api` | `@cosmic-dolphin/api` | Fastify REST API server |
| `apps/worker` | `@cosmic-dolphin/worker` | NestJS background job processor |
| `apps/web` | `@cosmic-dolphin/web` | Next.js web application |
| `apps/mobile` | `@cosmic-dolphin/mobile` | React Native mobile app |

---

## 🌍 Environment Variables

Backend dev scripts load root `.env`; clients use their public environment files:

```
cosmic-dolphin/
├── .env                      # Shared (DATABASE_URL, etc.)
├── apps/
│   ├── api/                  # Dev script reads root .env (PORT, auth configuration)
│   ├── web/.env.local        # NEXT_PUBLIC_* variables
│   ├── worker/               # Dev script reads root .env (queue config, AI keys)
│   └── mobile/.env           # EXPO_PUBLIC_API_URL and public Supabase config
```

### Example Configurations

**Shared `.env`:**
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:54322/postgres
SUPABASE_URL=http://localhost:54321
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**`apps/api/.env`:**
```env
PORT=3000
JWT_SECRET=your-jwt-secret
```

**`apps/web/.env.local`:**
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

**`apps/worker/.env`:**
```env
OPENROUTER_API_KEY=your-openrouter-key
```

### Using Staging/Production APIs

For frontend-only development against remote APIs:

```env
# apps/web/.env.local
NEXT_PUBLIC_API_URL=https://api.cosmic-dolphin.com

# apps/mobile/.env
EXPO_PUBLIC_API_URL=https://api.cosmic-dolphin.com
```

---

## 🛠️ Tech Stack

### Apps

| App | Framework | Port | Description |
|-----|-----------|------|-------------|
| `apps/api` | Fastify 4.x | 3000 | REST API with JWT auth |
| `apps/web` | Next.js 16 | 3001 | React webapp with App Router |
| `apps/worker` | NestJS 10.x | - | Background job processor |
| `apps/mobile` | React Native + Expo | - | iOS/Android mobile app |

### Packages

| Package | Technology | Description |
|---------|------------|-------------|
| `packages/apispec` | TypeSpec | API contract definitions |
| `packages/api-client` | OpenAPI Generator | Generated fetch client |
| `packages/shared` | TypeScript | Shared backend code |

### Infrastructure

- **Database**: PostgreSQL 15+ with pgvector, pgmq
- **Auth**: Supabase Auth + JWT
- **Queue**: pgmq (PostgreSQL Message Queue)
- **Deployment**: DigitalOcean App Platform
- **CI/CD**: GitHub Actions

---

## 🗄️ Database

### Local Development

Automated tests use the separate disposable Postgres described in [Testing](#-testing). They do not need the full Supabase stack. For app development requiring local Supabase auth/RPC, configure the environment for that local stack and use a CLI compatible with `supabase/config.toml`. Inventory the Docker context/resources before starting services.

```bash
# Optional full local Supabase stack; run from the repository root.
bunx supabase@2.122.1 start

# Apply pending migrations explicitly to that local stack.
bunx supabase@2.122.1 db push --local
```

A local reset discards development data. For automated tests, use the documented `db:test:reset` flow with explicit local environment values instead.

### Migrations

Migrations are in `supabase/migrations/`. Update the Kysely schema, repositories and contracts as appropriate, then verify the unmodified migrations against the disposable database.

```bash
bunx supabase@2.122.1 migration new my_migration_name
```

Production migration application belongs to the authorized backend workflow and its tested CLI pin. Do not infer a local target from plain `db push`: CLI versions changed its defaults. See the [release runbook](docs/runbooks/backend-and-testflight-release.md) before a CLI upgrade or production migration.

---

## 🔄 Background Jobs

The worker service uses **pgmq** for reliable message processing:

```typescript
// Send a job from API
await queueService.sendMessage('bookmarks', {
  type: 'process_bookmark',
  bookmarkId: '123'
});

// Worker processes it automatically via handlers
```

### Adding New Job Types

1. Define type in `packages/shared/src/types.ts`
2. Create handler in `apps/worker/src/queue/handlers/`
3. Register in `apps/worker/src/queue/queue.module.ts`

---

## 🚢 Deployment

### CI/CD Pipeline

GitHub Actions handles deployment with path-based filtering:

| Workflow | Main trigger paths (examples) | Deploys |
|----------|-------------------------------|---------|
| `deploy-backend.yml` | `apps/api/**`, `apps/worker/**`, `packages/shared/**`, migrations and backend workflow | Tests → production migrations → API and Worker |
| `deploy-web.yml` | `apps/web/**`, `packages/api-client/**` | Web app |
| `deploy-mobile.yml` | Mobile/client/contract paths; manual `destination` input | Nothing on push, only mobile checks. Builds are [local](docs/runbooks/backend-and-testflight-release.md#build-ios-locally-and-submit-it-once); EAS cloud builds start only by hand |

The workflow files are the source of truth for complete path filters. PR quality/accessibility checks are separate from deployment and can pass without exercising migrations or Docker image builds.

Follow the [backend and TestFlight release runbook](docs/runbooks/backend-and-testflight-release.md). It covers fresh generated inputs, serial local tests, image workspaces, the compatible migration CLI, exact-head release evidence and Apple processing/group assignment. A green scheduling job is not TestFlight availability.

### Manual Docker Build

Use a separately owned Docker build context when the default VM hosts other work. Inventory resources first; heavy compilation killed existing database containers in a shared 2 GB VM. The runbook gives explicit Linux API/worker build commands for a dedicated Colima profile, source isolation and cleanup. Do not stop or resize shared services to make room for a build.

---

## 🧪 Testing

```bash
# Fresh contract tests read compiled OpenAPI.
bun run apispec:compile
bun run db:test:up
bun run db:test:reset
node scripts/with-test-db.mjs bun run test:backend --concurrency=1

# Only after every task using this disposable database has finished:
bun run db:test:down
```

The test harness defaults to `postgres://postgres:postgres@127.0.0.1:5433/postgres`; [worktrees](docs/agents/worktrees.md) get their own port and container. Shared/API/worker suites truncate the same tables and must run serially, without native/API fixtures using that database.
Use `.env.test.example` only to override the local connection. The CI test job
uses the same container flow; the Supabase CLI and production credentials are
used only by the deployment migration job. See
[`packages/shared/README.md`](packages/shared/README.md#testing) for single-suite
commands and safety details.

---

## 📋 Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Port already in use | Check for running processes: `lsof -i :3000` |
| API client outdated | Regenerate: `bun run apispec` |
| Database connection failed | Check the configured SQL/Supabase endpoints and the appropriate local stack; tests use `bun run db:test:up` |
| Build fails | Clean and rebuild: `bun run clean && bun run build` |
| Type errors after API change | Regenerate client and fix imports |

### Debug Mode

```bash
# Verbose Turborepo output
bun run dev --verbosity=2

# Debug specific app
cd apps/api && bun --inspect run dev
```

---

## 🤝 Contributing

1. Create a feature branch: `git checkout -b feature/amazing-feature`
2. Make your changes
3. Run the [checks appropriate to your change](docs/agents/verification.md); backend tests need explicit local setup and serial execution
4. Run linting: `bun run lint`
5. Commit: `git commit -m 'Add amazing feature'`
6. Push: `git push origin feature/amazing-feature`
7. Create a Pull Request

### Guidelines

- Follow existing TypeScript patterns
- Add tests for new features
- Update TypeSpec when changing API contracts
- Ensure all packages build successfully

---

## 📚 Additional Documentation

- **API Specification**: `packages/apispec/*.tsp`
- **Shared Package**: `packages/shared/README.md`
- **Deployment Configs**: `.do/*.yml`
- **Agent guidance**: [AGENTS.md](AGENTS.md)
- **Release runbook**: [Backend and TestFlight](docs/runbooks/backend-and-testflight-release.md)
- **Retrospective**: [Save + Today’s 5](docs/retrospectives/2026-11-12-save-and-todays-5.md)

---

**License**: ISC  
**Version**: 2.0.0  
**Maintained by**: Cosmic Dolphin Team
