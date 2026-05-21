# Run guide — IssueFlow (TypeScript / NestJS)

Exact steps to install, build, run, and test the service. Tested on Windows 11 with PowerShell, Node 20, Docker Desktop.

## 1. Prerequisites

- Node.js 20+ (`node -v`)
- npm 10+ (`npm -v`)
- Docker Desktop running (`docker info`)

## 2. Configure environment

```powershell
cd "issueflow-typescript"
Copy-Item .env.example .env       # only if .env does not exist yet
```

Defaults in `.env` match `compose.yml` and are fine for local dev. The only value you should change for any non-local use is `JWT_SECRET`.

## 3. Start Postgres

```powershell
docker compose up -d
```

This starts Postgres 16 on `localhost:5432` (db `issueflow`, user `issueflow`, password `issueflow`). Wait ~5 seconds for it to come up. Verify:

```powershell
docker compose ps
```

## 4. Install dependencies

```powershell
npm install
```

## 5. Run the server

Development (watch mode, auto-reload):

```powershell
npm run start:dev
```

Production-style:

```powershell
npm run build
npm run start:prod
```

The server listens on `http://localhost:3000`. On first boot against an empty database, a default admin is seeded (only when `NODE_ENV !== 'production'`):

- username: `admin`
- password: `admin123` (override with `SEED_ADMIN_PASSWORD` env var)

## 6. Smoke-test the API

Once `npm run start:dev` says `Nest application successfully started`, in a second PowerShell window:

```powershell
$login = @{ username = "admin"; password = "admin123" } | ConvertTo-Json
$token = (Invoke-RestMethod -Uri http://localhost:3000/auth/login `
  -Method Post -ContentType "application/json" -Body $login).accessToken
$headers = @{ Authorization = "Bearer $token" }

# Sanity: whoami
Invoke-RestMethod -Uri http://localhost:3000/auth/me -Headers $headers
```

For the full step-by-step smoke walkthrough (login, RBAC, tickets, comments, audit log, dependencies, soft-delete), see [Instructions.md](Instructions.md).

## 7. Tests

```powershell
npm run test           # unit tests (Jest, *.spec.ts under src/)
npm run test:cov       # with coverage
npm run test:e2e       # e2e tests (test/jest-e2e.json)
```

Run a single test file:

```powershell
npx jest path/to/file.spec.ts
```

### What the unit suite covers

The test suite focuses on the three correctness pillars from the spec — state machine boundaries, concurrency exceptions, and dependency blocking rules — plus the auth blacklist and the auto-escalation engine.

- **State machine progression** — `src/tickets/ticket-status.machine.spec.ts`
  - Full forward/backward/skip transition matrix; `DONE` is terminal.
- **State machine via the service layer** — `src/tickets/tickets.service.spec.ts`
  - Forward transitions allowed; backward and skip-forward rejected with `400`; `DONE` tickets are immutable for any update.
- **Concurrency / optimistic locking** — `src/tickets/tickets.service.spec.ts`
  - `OptimisticLockVersionMismatchError → 409`, `EntityNotFoundError → 404`, `dto.version` propagated into the lock, and `isOverdue` cleared on manual priority PATCH.
- **Dependency blocking rules** — `src/tickets/tickets.service.spec.ts`
  - Rejections for self-block (400), cross-project (400), duplicate (409), cycle (400), and DONE transition while any blocker is still open (400).
- **Auto-escalation engine** — `src/tickets/auto-escalation.service.spec.ts`
  - `LOW → MEDIUM → HIGH → CRITICAL` bumps; idempotent on `CRITICAL + isOverdue`; `CRITICAL + !isOverdue` saves but writes no audit row; failed `save()` writes no audit row.
- **JWT logout blacklist** — `src/auth/auth.service.spec.ts`
  - Revoked tokens are blocked; expired entries are evicted on read; undecodable / no-exp / empty tokens are silently ignored; `login()` envelope shape.

Tests use mocked repositories — no Postgres is required to run `npm run test`.

## 8. Lint / format

```powershell
npm run lint           # eslint --fix
npm run format         # prettier --write
```

## 9. Reset the database

If TypeORM auto-sync gets out of step with the entities (e.g., after an entity rename):

```powershell
docker compose down -v
docker compose up -d
# then restart npm run start:dev
```

`-v` removes the named volume so the schema is recreated cleanly on next boot. All data is lost.

## 10. Stopping everything

```powershell
# Server window
Ctrl+C

# Postgres
docker compose down
```

---

## What ships in this project

| Capability                | Endpoint family                                              |
| ------------------------- | ------------------------------------------------------------ |
| Auth (JWT)                | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`      |
| Users CRUD                | `/users`, `/users/:id`, `POST /users/update/:id`             |
| Projects CRUD + restore   | `/projects`, `/projects/deleted`, `/projects/:id/restore`    |
| Tickets CRUD + restore    | `/tickets`, `/tickets/deleted`, `/tickets/:id/restore`       |
| Ticket dependencies       | `/tickets/:id/dependencies[/:blockerId]`                     |
| Comments + mentions       | `/tickets/:id/comments`, `/users/:id/mentions`               |
| Audit log (ADMIN)         | `/audit-logs`                                                |
| Workload                  | `/projects/:id/workload`                                     |
| CSV export / import       | `GET /tickets/export`, `POST /tickets/import`                |
| Attachments               | `/tickets/:id/attachments[/:attachmentId]`                   |
| Auto-escalation scheduler | runs every minute (`AutoEscalationService`)                  |
| Auto-assignment           | runs inside `TicketsService.create` when `assigneeId` absent |

## Known limitations

- **JWT logout** stores revoked tokens in an in-memory `Map` with TTL eviction. Restarting the server forgets revocations until the token's natural `exp`. For multi-replica deployments, swap for Redis.
- **TypeORM `synchronize: true`** in non-production. Replace with migrations before any real environment.
- **Attachments** are stored on the local filesystem under `./uploads/`. For production use object storage (S3 / GCS / Azure Blob).
