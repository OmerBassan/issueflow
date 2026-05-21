# IssueFlow – Ticket Management Backend Platform

A RESTful backend service for project and issue tracking, built with **NestJS 10 (TypeScript)**, **TypeORM**, and **PostgreSQL**.

**Full setup, build, and test steps → [run.md](run.md)**

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | NestJS 10 (TypeScript) |
| ORM | TypeORM 0.3 |
| Database | PostgreSQL 16 (via Docker) |
| Auth | JWT (Passport) + in-memory revocation blacklist |
| Testing | Jest (unit tests with mocked repositories) |

---

## Quick Start

**Prerequisites:** Node 20+, npm 10+, Docker Desktop running.

```bash
# 1. Copy env file (defaults match compose.yml — no edits needed for local dev)
cp .env.example .env

# 2. Start Postgres
docker compose up -d

# 3. Install dependencies
npm install

# 4. Start the server (watch mode)
npm run start:dev
```

The server starts at `http://localhost:3000`. On first boot a default admin is seeded:

- **username:** `admin`
- **password:** `admin123`

Get a token and verify:

```bash
curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq .accessToken
```

### Run tests

```bash
npm run test          # unit tests (no Postgres needed)
npm run test:cov      # with coverage report
```

> Unit tests use mocked repositories — Docker does not need to be running.

For the full walkthrough (smoke test, RBAC, edge cases, DB reset) see **[run.md](run.md)**.

---

## Project Structure

```
src/
├── auth/           # JWT login/logout, guards, @Public() decorator
├── users/          # User entity, CRUD, role management
├── projects/       # Project entity, CRUD, soft delete + restore
├── tickets/        # Ticket entity, state machine, dependencies, CSV, auto-assignment
├── comments/       # Comments, @mention parsing and persistence
├── audit-log/      # Cross-cutting audit interceptor + read endpoint
└── attachments/    # Multipart file upload, MIME validation

skills/             # AI coding skills used during development
Plan.md             # Implementation roadmap
prompts.md          # AI prompt log (models: Gemini, Claude Sonnet 4.6 / Opus 4.7)
run.md              # Full setup and test runbook
```

---

## API Reference

### Authentication

| Description | Endpoint | Request Body | Response |
|---|---|---|---|
| Login (get JWT) | `POST /auth/login` | `{ "username": "...", "password": "..." }` | `{ "accessToken": "...", "tokenType": "Bearer", "expiresIn": 3600 }` |
| Logout (invalidate token) | `POST /auth/logout` | — | 200 |
| Current user | `GET /auth/me` | — | user object |

### Users

| Description | Endpoint | Request Body |
|---|---|---|
| List all users | `GET /users` | — |
| Get user by ID | `GET /users/:userId` | — |
| Create user | `POST /users` | `{ "username", "email", "fullName", "role": "DEVELOPER\|ADMIN" }` |
| Update user | `POST /users/update/:userId` | partial user fields |
| Delete user | `DELETE /users/:userId` | — |
| User's mentions | `GET /users/:userId/mentions?page=1&pageSize=20` | — |

### Projects

| Description | Endpoint | Request Body |
|---|---|---|
| List projects | `GET /projects` | — |
| Get project | `GET /projects/:projectId` | — |
| Create project | `POST /projects` | `{ "name", "description", "ownerId" }` |
| Update project | `PATCH /projects/:projectId` | partial project fields |
| Soft-delete project | `DELETE /projects/:projectId` | — |
| List deleted (ADMIN) | `GET /projects/deleted` | — |
| Restore (ADMIN) | `POST /projects/:projectId/restore` | — |
| Workload | `GET /projects/:projectId/workload` | — |

### Tickets

| Description | Endpoint | Notes |
|---|---|---|
| List by project | `GET /tickets?projectId=:id` | |
| Get ticket | `GET /tickets/:ticketId` | |
| Create ticket | `POST /tickets` | `assigneeId` optional — auto-assigns to least-loaded dev |
| Update ticket | `PATCH /tickets/:ticketId` | state machine enforced; requires `version` for optimistic lock |
| Soft-delete | `DELETE /tickets/:ticketId` | |
| List deleted (ADMIN) | `GET /tickets/deleted?projectId=:id` | |
| Restore (ADMIN) | `POST /tickets/:ticketId/restore` | |
| Export CSV | `GET /tickets/export?projectId=:id` | fields: id, title, description, status, priority, type, assigneeId |
| Import CSV | `POST /tickets/import` | multipart: `file` + `projectId`; returns `{ created, failed, errors[] }` |

**Ticket status transitions (forward-only, `DONE` is terminal):**
`TODO → IN_PROGRESS → IN_REVIEW → DONE`

**Priority levels:** `LOW → MEDIUM → HIGH → CRITICAL`

### Comments & Mentions

| Description | Endpoint |
|---|---|
| List comments for ticket | `GET /tickets/:ticketId/comments` |
| Add comment | `POST /tickets/:ticketId/comments` |
| Update comment | `PATCH /tickets/:ticketId/comments/:commentId` |
| Delete comment | `DELETE /tickets/:ticketId/comments/:commentId` |

`@username` mentions in comment content are parsed, validated, persisted, and returned as `mentionedUsers[]` on each comment.

### Dependencies

| Description | Endpoint | Body |
|---|---|---|
| Add blocker | `POST /tickets/:ticketId/dependencies` | `{ "blockedBy": 42 }` |
| List blockers | `GET /tickets/:ticketId/dependencies` | — |
| Remove blocker | `DELETE /tickets/:ticketId/dependencies/:blockerId` | — |

Cycle detection (BFS) rejects circular dependencies with `400`.

### Attachments

| Description | Endpoint |
|---|---|
| Upload file | `POST /tickets/:ticketId/attachments` (multipart `file`, max 10 MB) |
| Delete attachment | `DELETE /tickets/:ticketId/attachments/:attachmentId` |

### Audit Log

| Description | Endpoint | Query params |
|---|---|---|
| List audit entries | `GET /audit-logs` | `entityType`, `entityId`, `action`, `actor` |

All state-changing operations write an audit row via a cross-cutting NestJS interceptor. Scheduler actions use `actor: SYSTEM`.

---

## Background Automation

- **Auto-assignment** — tickets created without `assigneeId` are assigned to the DEVELOPER in the project with the fewest open tickets.
- **Auto-escalation** — a cron job runs every minute, finds tickets past their `dueDate`, and bumps priority (`LOW→MEDIUM→HIGH→CRITICAL`). Idempotent on `CRITICAL`.

---

## Known Limitations

- JWT revocations are stored in-memory. Restarting the server forgets them; for multi-replica use, replace with Redis.
- `synchronize: true` is on for dev. Replace with TypeORM migrations before any real deployment.
- Attachments are stored on the local filesystem under `./uploads/`. For production use object storage.
