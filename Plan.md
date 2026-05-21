# IssueFlow Backend Development Roadmap (AT&T Home Assignment)

This document outlines a comprehensive, phase-by-phase implementation plan for building the **IssueFlow** project management platform API. It is tailored for development using **TypeScript (NestJS 10)**, **PostgreSQL**, and AI-assisted coding tools (e.g., Cursor with custom NestJS/PostgreSQL/Code Review skills).

---

## Phase 1: Project Setup & Infrastructure

**Goal:** Establish a clean, production-ready development environment and baseline configurations.

- **npm Package Installs:** Install all missing dependencies before writing any code:
  ```bash
  npm install @nestjs/jwt @nestjs/passport passport passport-jwt @nestjs/schedule @nestjs/config bcrypt
  npm install --save-dev @types/passport-jwt @types/bcrypt
  ```
- **Environment Config (`.env` + `@nestjs/config`):**
  - Create `.env` file with `JWT_SECRET`, `JWT_EXPIRES_IN`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
  - Register `ConfigModule.forRoot({ isGlobal: true })` in `AppModule`.
- **Docker Containers:** Start the local PostgreSQL instance via `docker compose up -d`.
- **Database Connection (TypeORM):** Register `TypeOrmModule.forRootAsync(...)` in `AppModule` using `ConfigService` — connect to Postgres with `synchronize: true` (dev only) and `autoLoadEntities: true`.
- **Global Configuration:**
  - Register `ValidationPipe` globally in `main.ts` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`).
  - Implement a global exception filter to standardize API error responses.
- **Start `prompts.md`:** Create `prompts.md` now and log all AI interactions throughout development (model used: Claude Sonnet 4.6). Update after every meaningful AI-assisted session.

---

## Phase 2: Core User Management & Authentication

**Goal:** Implement secure access control and identify system users.

- **User Entity & Roles:**
  - Fields: `id`, `username` (unique), `email` (unique), `fullName`, `role` (`ADMIN` | `DEVELOPER`), `password` (hashed, never returned in responses), `createdAt`.
  - Role must be enum-constrained.
- **Password Hashing:** Use `bcrypt` (`bcrypt.hash`) on `POST /users` to store hashed password. Use `bcrypt.compare` on login. Never return `password` field in any response.
- **User CRUD Endpoints** (implement all five, exact paths per README):
  - `GET /users` — list all users.
  - `GET /users/:userId` — get user by ID.
  - `POST /users` — create user (accepts: `username`, `email`, `fullName`, `role`, `password`).
  - `POST /users/update/:userId` — update user (`fullName`, `role`). **Note: POST not PATCH per README spec.**
  - `DELETE /users/:userId` — delete user.
- **Authentication Engine:** Implement JWT-based authentication using `@nestjs/jwt` + `@nestjs/passport`. Read `JWT_SECRET` and `JWT_EXPIRES_IN` from `ConfigService`.
- **Token Blacklist:** Maintain an in-memory `Set<string>` in `AuthService` to invalidate tokens on logout. On every authenticated request, check if the token's `jti` (or full token) is in the blacklist before allowing access.
- **Auth Endpoints:**
  - `POST /auth/login`: Validate `username` + `password` via bcrypt, return signed JWT `{ accessToken, tokenType: "Bearer", expiresIn }`.
  - `POST /auth/logout`: Add current token to blacklist `Set`. Return 200.
  - `GET /auth/me`: Return authenticated user profile (no password field).
- **JWT Guard + Roles Guard:**
  - Create `JwtAuthGuard` (extends `PassportAuthGuard('jwt')`).
  - Create `RolesGuard` + `@Roles()` decorator.
  - Apply `JwtAuthGuard` globally (or per-controller). Apply `RolesGuard` on ADMIN-only endpoints.
- **Project Core CRUD:** Implement endpoints to create and update `Projects` (each project acting as a boundary container for tickets).

---

## Phase 3: Tickets, Comments & Concurrency Control

**Goal:** Build the primary workflow machine and protect data integrity against parallel mutations.

- **Ticket Schema:** Define the `Ticket` entity with all mandatory and optional fields:
  - Required: `title`, `description`, `status` (`TODO`|`IN_PROGRESS`|`IN_REVIEW`|`DONE`), `priority` (`LOW`|`MEDIUM`|`HIGH`|`CRITICAL`), `type` (`BUG`|`FEATURE`|`TECHNICAL`), `projectId`.
  - Optional: `assigneeId`, `dueDate` (ISO-8601 datetime).
  - System-managed: `isOverdue` (boolean, default `false`), `deletedAt` (soft delete), `version` (optimistic lock).
- **Ticket Routing:** `GET /tickets?projectId=:projectId` — fetch all tickets by project via **query param**, not a nested route. Also `GET /tickets/:ticketId`.
- **Workflow State Machine:** Enforce rigid forward-only status progression: `TODO` → `IN_PROGRESS` → `IN_REVIEW` → `DONE`. Reject backward transitions with `400`.
- **Immutability Rules:** Tickets in `DONE` status are read-only — any update attempt returns `400`.
- **Comment Streams:** Implement CRUD endpoints for comments within a ticket (`POST`, `GET`, `PATCH`, `DELETE` on `/tickets/:id/comments`).
- **Concurrency Shield (Optimistic Locking):**
  - Add `@VersionColumn()` to `Ticket` and `Comment` entities (TypeORM built-in).
  - Any conflicting concurrent update throws a `409 Conflict` exception.

---

## Phase 4: Extended Features – Part 1 (Tracking & Deletions)

**Goal:** Inject history tracking, relational dependencies, and safe deletion practices.

- **AuditLog Entity:** Fields: `id`, `action` (string e.g. `CREATE`/`UPDATE`/`DELETE`/`AUTO_ASSIGN`/`AUTO_ESCALATE`), `entityType` (string e.g. `TICKET`/`PROJECT`), `entityId`, `performedBy` (nullable userId — null when actor is SYSTEM), `actor` (`USER` | `SYSTEM` enum), `timestamp`.
- **Audit Log Interceptor:** Create a global NestJS Interceptor that captures all state-changing mutations (`POST`, `PUT`, `PATCH`, `DELETE`). Writes `AuditLog` row with `actor = USER`, `performedBy = req.user.id`, `timestamp`, target entity info.
- `**GET /audit-logs` Endpoint:** Expose read endpoint with optional query param filters: `entityType`, `entityId`, `action`, `actor`. Return array of audit log records.
- **Ticket Dependencies:** Map a self-referencing Many-to-Many relation (`BlockedBy`) on the Ticket entity. Prevent transition to `DONE` if any blockers are not `DONE`. Both tickets must exist and belong to same project. Endpoints: `POST /tickets/:id/dependencies`, `GET /tickets/:id/dependencies`, `DELETE /tickets/:id/dependencies/:blockerId`.
- **Soft Delete Strategy:**
  - `deletedAt` timestamp column on `Project` and `Ticket` entities.
  - Standard fetch queries exclude soft-deleted records.
  - `GET /tickets/deleted?projectId=:id` — ADMIN only, lists soft-deleted tickets (requires `projectId` query param).
  - `GET /projects/deleted` — ADMIN only, lists soft-deleted projects.
  - `POST /tickets/:id/restore` and `POST /projects/:id/restore` — ADMIN only, restores soft-deleted record.

---

## Phase 5: Extended Features – Part 2 (Files, Mentions & CSV)

**Goal:** Enable rich text parsing, file handling, and external data interoperability.

- **File Attachments:**
  - Configure multer `diskStorage` to save files to local `uploads/` directory.
  - `Attachment` entity fields: `id`, `ticketId`, `filename` (stored name), `originalName`, `contentType`, `path`.
  - `POST /tickets/:ticketId/attachments` — multipart upload, validate size (≤10MB) and MIME type (`image/png`, `image/jpeg`, `application/pdf`, `text/plain`). Reject others with `400`.
  - `DELETE /tickets/:ticketId/attachments/:attachmentId`.
- **Regex Mention**
- **s:**
  - Parse `@username` (case-insensitive) from comment content on create/update.
  - Validate each mention against existing users. Persist as `Mention` relation rows.
  - On comment update: diff old vs new mentions — create new ones, delete removed ones.
  - Return `mentionedUsers: [{ id, username, fullName }]` in every comment response.
  - `GET /users/:userId/mentions` — paginated (`page`, `pageSize` query params), sorted newest-first. Response shape: `{ data: [...], total: n, page: n }`.
- **CSV Processing Engine:**
  - `GET /tickets/export?projectId=:projectId`: Return CSV with fields: `id`, `title`, `description`, `status`, `priority`, `type`, `assigneeId`. Set `Content-Type: text/csv`.
  - `POST /tickets/import`: Accept CSV file (`multipart/form-data`) + `projectId` form field. Parse with `csv-parse` (handles embedded commas and quotes). Partial success. Return `{ created: n, failed: n, errors: [...] }`.

---

## Phase 6: Core Automation & Background Task Schedulers

**Goal:** Empower the API with autonomous logic for task allocation and urgency tracking.

- **Smart Workload Allocator (Auto-Assignment):**
  - On ticket creation without `assigneeId`: query DEVELOPER users in the project, count their non-`DONE` tickets, assign to lowest count. Tie-break by earliest `createdAt`.
  - If no DEVELOPER users exist in project: create ticket with `assigneeId = null`, no error.
  - Write `AuditLog` entry: `actor = SYSTEM`, `action = AUTO_ASSIGN`, `performedBy = null`.
- `**GET /projects/:projectId/workload` Endpoint:** Returns `[{ userId, username, openTicketCount }]` for all DEVELOPER users in the project, sorted ascending by `openTicketCount`. (Non-DONE tickets only.)
- **Auto-Escalation Engine (Cron Job):**
  - Register `ScheduleModule.forRoot()` in `AppModule`.
  - `@Cron(...)` task: scan non-`DONE` tickets where `dueDate` is set and `dueDate < now`.
  - For each: if priority < `CRITICAL`, promote one level (`LOW`→`MEDIUM`→`HIGH`→`CRITICAL`).
  - When priority reaches `CRITICAL` and still overdue: set `isOverdue = true`.
  - `CRITICAL` tickets: escalation is idempotent — never escalate further.
  - Manual `PATCH /tickets/:id` with explicit `priority`: clear `isOverdue`, reset escalation state.
  - Write `AuditLog` entry per escalated ticket: `actor = SYSTEM`, `action = AUTO_ESCALATE`, `performedBy = null`.

---

## Phase 7: Testing, Documentation & AI Compliance

**Goal:** Validate core compliance metrics, document commands, and fulfill AT&T HR constraints.

- **Automated Testing Suite:** Write unit and integration tests focusing heavily on concurrency exceptions, state machine progression boundaries, and dependency blocking rules.
- **Operational Runbook (`run.md`):** Author a crystal-clear guide detailing step-by-step instructions on environment setup, Docker orchestration commands, building procedures, application execution, and test suite execution.
- **AI Transparency Manifesto (`prompts.md`):** Finalize and structure the prompts log maintained throughout development. State explicitly: model used (Claude Sonnet 4.6), all system instructions, skills, and core prompts used.

