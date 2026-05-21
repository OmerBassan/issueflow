# AI-assisted prompts log

Below is a log of the key prompts I used with Gemini and Claude Code while working on the IssueFlow assignment. I used Gemini mostly for architectural research and evaluating trade-offs, and Claude Code to speed up implementation and scaffolding. The log is ordered chronologically.

**Models used:** Gemini (research & trade-off analysis) · Claude Sonnet 4.6 and Claude Opus 4.7 (`claude-sonnet-4-6`, `claude-opus-4-7` via Claude Code) for implementation, scaffolding, debugging, and code review.

## Phase 0 — Investigation & Initial Planning

### Assignment Read-Through & Requirement Extraction (Gemini)

> I have a backend engineering home assignment. I'm attaching the requirements PDF. Please read it carefully and help me understand the full scope: what exactly needs to be built, what are the explicit constraints, and which requirements feel like they might mess me up if I miss them early? I'd also like you to flag anything non-obvious that I might accidentally skip.

### High-Level Project Overview & Scope Framing (Gemini)

> Based on the requirements, I want to make sure I understand the full picture before writing the code. can you give me a high-level summary of the system? the main entities, how they relate, and the key behaviors? I'm trying to build a mental model of the whole thing before I start so I don't back myself into a corner later.

### Tech Stack Comparison: Java (Spring Boot) vs TypeScript (NestJS) (Gemini)

> I got two options of implementation: one in Java (Spring Boot) and one in TypeScript (NestJS). I'm not sure yet which to choose. Can you compare both for this specific use case? Things I care about: which framework considered modern and useful, durability, how straightforward JWT auth + guards are to implement, and long-term relevance for a junior developer. Which would you recommend and why?

**-> Decision:** Went with NestJS. More relevant for a junior dev, TypeScript native, and the guard/decorator system maps directly to what the spec needs.

### Database & ORM Comparison: TypeORM vs Prisma vs Drizzle (Gemini)

> I've decided to go with the TypeScript/NestJS stack. The starter already has TypeORM configured, but I want to understand the trade-offs before I commit to it. How do TypeORM, Prisma, and Drizzle compare in terms of NestJS integration and general dev experience for someone still learning? Is there a reason to switch away from TypeORM here, or should I just stick with what's already wired up?

**-> Decision:** Stayed with TypeORM. Already wired up in the starter and the decorator-based model fits naturally with NestJS.

### Authentication Approach Comparison: JWT vs Session vs OAuth (Gemini)

> The spec requires a logout endpoint that invalidates the JWT. JWTs are stateless by design, so we needs some server-side state. I've few options: short-lived tokens with refresh tokens, an in-memory or Redis blacklist, and session-based auth. Can you walk me through the trade-offs? I'm building this solo and I don't want to over-engineer, but I also need to satisfy the "logout must invalidate the token" requirement. What'should i do?

**-> Decision:** Went with an in-memory blacklist. Simple, no extra infrastructure, and actually satisfies the requirement.

### High-Level Architecture & Module Layout (Claude Code)

> I've settled on: NestJS + TypeORM + PostgreSQL + JWT with an in-memory blacklist. Before I write any code, I want to plan the module structure. Based on the @README.md help me design a clean NestJS module layout. What should the folder structure look like? Which modules need to be global? go ahead.

### Incremental Roadmap & Phase Breakdown (Claude Code)

> Now that we have a module structure, help me build an ordered implementation roadmap. I want each phase to produce working, testable code. start with DB wiring, entities, and auth. give me phase names and what gets built in each, especially what needs to be ready before the feature modules start.

---

## Phase 1 — Project Setup & Installation

### Local Environment Bring-Up: Node, Docker, PostgreSQL (Claude Code)

> I have Node and docker installed. help me bring up the Postgres instance using @compose.yml and verify the connection is working. what commands do I run and in what order?

### NestJS Project Scaffolding & Folder Conventions (Claude Code)

> The starter project is already set up. based on our module plan, help me create the right folder structure under src/ (one folder per feature with a module, service, and controller). follow @Skills/agent-nestjs-skills/.

### Dependency Installation & Justification (Claude Code)

> what packages do I need to install for this project? I know there're jwt, typeorm, bcrypt involved. give me the exact npm install commands and a short reason for each package.

### `bcrypt` vs `bcryptjs` Comparison for Windows Compatibility (Gemini)

> I'm on windows and getting native module compilation errors when installing bcrypt. I found bcryptjs as an alternative. what's the actual difference between them?

**-> Decision:** Switched to bcryptjs. Pure JS, no native compilation, works on Windows without issues.

### Global Configuration: ConfigModule, ValidationPipe, Global Exception Filter (Claude Code)

> I want to wire up the global setup: ConfigModule for env vars, a global ValidationPipe for DTO validation, and a global exception filter for consistent error responses. show me where to add all of this in @main.ts and @app.module.ts. proceed

### Docker Compose & Postgres Wiring via TypeORM (Claude Code)

> Postgres is running. now help me wire TypeORM into the app. I want to connect using the credentials from @compose.yml, with synchronize: true for development. show me the TypeOrmModule.forRoot config and where it goes in @app.module.ts.

### Smoke Test Convention (Claude Code)

> one more thing. at the end of each phase I want a quick smoke test to confirm the app still boots and the main flows work before we move on to the next phase.

---

## Phase 2 — Users, Authentication & Authorization

### Token Revocation Strategy Comparison: In-Memory vs Redis vs Short-Lived + Refresh (Gemini)

> I'm going with an in-memory blacklist for logout. what are the trade-offs vs Redis or short-lived tokens? what should I watch out for with in-memory in production?

**-> Decision:** Kept the in-memory approach and added lazy expiry eviction to keep memory bounded.

### Users Module: Entity, Hashing & CRUD (Claude Code)

> let's implement the users module. based on @TDP_issueflow_requirements.pdf and @Plan.md: User entity with role enum, hash passwords with bcryptjs, wire CRUD endpoints. map postgres unique violations to 409.

### Auth Module: JWT, Passport, Guards & `@Public()` Decorator (Claude Code)

> build the auth module based on @Plan.md: local strategy for login, JWT strategy for route protection, JwtAuthGuard globally, RolesGuard, @Public() decorator to opt out, and logout with token blacklisting. follow @Skills/agent-nestjs-skills/ security rules.

---

## Phase 3 — Projects, Tickets, Comments & Concurrency

### Projects & Tickets: Entities, State Machine & Concurrency (Claude Code)

> let's build projects and tickets. based on @TDP_issueflow_requirements.pdf and @Plan.md: Project entity with CRUD and soft delete, Ticket entity with enums, forward-only state machine (DONE is immutable), optimistic locking via @VersionColumn. use @postgresql-skill/SKILL.md for index decisions.

### Comments Module (Claude Code)

> now the comments module. author should come from the JWT, not the request body. support mention parsing in the content, validate mentioned users exist, persist them, and return them in responses. based on @TDP_issueflow_requirements.pdf.

---

## Phase 4 — Audit Log, Dependencies & Soft Delete

### Audit Log: Entity & Cross-Cutting Interceptor (Claude Code)

> audit log time. based on @Plan.md I want a single NestJS interceptor that logs all actions, not writes scattered in each service. create the AuditLog entity, enums, and the interceptor. use @Skills/agent-nestjs-skills/ interceptor rules.

### Ticket Dependencies with Cycle Detection (Claude Code)

> add ticket dependencies. tickets can block each other but cycles aren't allowed. implement the self-referencing relation and a BFS cycle check before adding a new edge. map cycle violations to 400.

### Soft Delete Restore & ADMIN-Only Endpoints (Claude Code)

> add restore endpoints and deleted-list endpoints for tickets and projects. both should be ADMIN-only. based on @TDP_issueflow_requirements.pdf. go ahead

---

## Phase 5 — Attachments, Mentions & CSV

### CSV & Attachment Storage Research (Gemini)

> i have two questions:
>
> 1. node CSV libraries: csv-parse/csv-stringify vs papaparse vs fast-csv for a NestJS backend, which should I use?
> 2. attachment storage local filesystem vs S3-compatible. I don't need real S3 for this, just what's the right pattern to follow?

**-> Decision:** Used csv-parse/csv-stringify (already in the starter dependencies). Kept attachments on local filesystem for simplicity.

### Mentions Module (Claude Code)

> let's build the mentions feature. based on @TDP_issueflow_requirements.pdf: parse @username from comment content, validate the users exist, persist and return them in responses. also add a paginated GET /users/:userId/mentions endpoint.

### Attachments & CSV Import/Export (Claude Code)

> now attachments and CSV. file upload on POST /tickets/:ticketId/attachments with MIME validation, GET /tickets/export as CSV, and POST /tickets/import with partial-success (return created/failed/errors).

---

## Phase 6 — Automation & Background Schedulers

### Auto-Assignment & Workload Endpoint (Claude Code)

> let's implement auto-assignment. when a ticket is created without an assigneeId, auto-assign to the least busy dev in the project (least open tickets). also add GET /projects/:projectId/workload that returns open ticket counts per user. based on @Plan.md.

### Auto-Escalation Scheduler & SYSTEM Audit Rows (Claude Code)

> now the auto-escalation cron job. runs on a schedule, finds overdue tickets and bumps their priority, writes audit rows with actor=SYSTEM. make it idempotent. based on @TDP_issueflow_requirements.pdf.

---

## Code Review Passes

### Full Code Review: Spec, Best Practices & Security (Claude Code)

> do a full code review of the whole project. use the @code-review/SKILL.md skill. check against @TDP_issueflow_requirements.pdf and @Plan.md anything missing from the spec, NestJS anti-patterns and security issues (privilege escalation, input validation, token handling).

### Spec-Gap & Quality Audit (Claude Code)

> now a focused quality pass. look for spec gaps I might have missed, fix anything that feels inconsistent across modules.

---

## Refactoring & Spec-Gap Fixes

### Entity Update Pattern & Auth Fixes (Claude Code)

> a few fixes from the review:
>
> 1. replace Object.assign(entity, dto) with an update that skips undefined fields
> 2. block self-promotion to ADMIN on POST /users/update/:userId
> 3. GET /auth/me should return full profile (email, fullName), not just id and username

### Attachment, Overdue & Routing Fixes (Claude Code)

> more fixes:
>
> 1. validate MIME type on attachment upload, reject invalid files
> 2. isOverdue should clear when priority is manually patched
> 3. bounded JWT blacklist add lazy expiry eviction so it doesn't grow forever
> 4. static routes like /deleted and /export are being swallowed by :ticketId, fix the ordering

---

## Debugging Sessions

### Audit Interceptor Race Condition & Optimistic Lock Mapping (Claude Code)

> two bugs:
>
> 1. the audit interceptor has a race condition, tap fires before the DB write completes. need to switch to concatMap
> 2. TypeORM optimistic lock errors aren't being caught, they're returning 500 instead of 409

### ParseIntPipe & Cascade Delete Bugs (Claude Code)

> two more:
>
> 1. ParseIntPipe on :ticketId is conflicting with static paths like /deleted and /export
> 2. deleting a comment isn't cleaning up the comment_mentions join table, looks like a cascade config issue

### Cycle Detection Off-By-One (Claude Code)

> the BFS cycle detection is giving wrong results in some cases. I think there's an off-by-one in how I initialize the visited set. walk through it with me and lets fix it.

---

## Phase 7 — Testing

### Test Strategy (Claude Code)

> before writing tests, mocked repositories or integration tests with real postgres? given what I've built, what makes more sense and will actually catch real bugs?

**-> Decision:** Went with mocked repositories. Faster to run and good enough for the business logic and edge cases in scope.

### Core Test Suites (Claude Code)

> let's write the main test suites based on @Plan.md:
>
> - state machine: forward, backward, skip, DONE-immutability
> - optimistic lock and EntityNotFound exception mapping
> - dependency rules: self-dependency, cross-project, duplicate, cycle

### Automation & Auth Tests (Claude Code)

> now:
>
> - auto-escalation: bumps, idempotency, audit side-effects
> - JWT blacklist: revocation, expiry eviction, edge tokens

---

## Final Submission Preparation

### `run.md` Runbook (Claude Code)

> write the run.md. exact steps: install deps, start the DB, build, run the app, run the tests. based on @TDP_issueflow_requirements.pdf.

### Cleanup & Final Sanity Sweep (Claude Code)

> do a final cleanup pass, make sure everything is in the right place for submission, then run npm run build and npm run test and confirm both pass.

