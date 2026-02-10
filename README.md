# Finlog: Pure Financial Logging

Finlog is a financial logging application built around a **pure, deterministic, and stateless engine**. The project follows an "Engine-First" philosophy: the engine is the single source of truth for logic, while clients (CLI, PWA) are "dumb terminals" that capture input and display state.

## 🏗 Architecture

The project is a TypeScript monorepo:

- **`packages/engine`**: Core logic (Pure TS). Pipeline: `Input String` -> `Tokenize` -> `Parse` -> `Validate` -> `Normalize` -> `Execute` -> `Result`. No side effects, no DB, no network.
- **`apps/api`**: Hono-based Cloudflare Worker. Handles persistence (PostgreSQL 18 + Drizzle), authentication (Clerk), and orchestrates the engine.
- **`apps/cli`**: Interactive Commander + Readline REPL. Features device-code style authentication and real-time command execution.
- **`docs/`**: Specification for grammar, architecture, and client contracts.

---

## 🚀 Current State & Milestones

### 1. The Engine (v1 Complete)
- Supports implicit expenses (`50 coffee`), explicit expenses (`rm 50 coffee`), and explicit income (`add 5000 salary`).
- Supports segments using `.` separator (e.g., `add 100 refund . personal . tag1 tag2`).
- Returns `Result` types (using `neverthrow` philosophy) instead of throwing errors.

### 2. Authentication (CLI Device Flow)
- **Flow**: `finlog login` -> API provides a URL with a user code -> User logs in via Clerk in the browser and enters the code -> API syncs Clerk User (Email/Name) to local DB -> CLI receives a long-lived device token.
- **Backend**: Uses a manual fallback for token verification (`@clerk/backend`) because the standard `@hono/clerk-auth` helper sometimes returns `undefined` in the local worker environment.
- **Auto-Provisioning**: Users are created/updated in the local `users` table automatically during the verification step.

### 3. Database (PostgreSQL 18 + Drizzle)
- **Tables**: `users`, `transactions`, `cli_sessions`, `tags`, `categories`.
- **Idempotency**: All commands use a `command_id` (UUIDv7) to ensure exactly-once processing.
- **Cleanup**: The `cli_sessions` table automatically purges expired sessions whenever a new login request is started.

### 4. CLI / REPL
- **REPL**: A robust Readline-based interface with tab-completion for commands, categories, and tags.
- **Commands**: `add`, `rm`, `list`, `summary`, `category`, `tag`, `login`, `logout`, `whoami`.
- **Fixes**: Resolved a critical bug where `readline` listeners were stacking during recursion, causing double characters and double printing.

---

## 💡 Gotchas & Security

- **Database Truncation**: The `users` table was truncated on **Feb 11, 2026**, to apply a schema change (`email` and `name` are now mandatory and synced from Clerk). **Existing CLI sessions are invalid; users must run `login` again.**
- **Manual Token Verification**: If `getAuth(c)` returns `undefined`, the API falls back to manual JWT verification via `verifyToken`. This ensures the CLI flow works even if Clerk's Hono middleware is finicky.
- **Environment Variables**:
  - `CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY`: Must be set in `apps/api/.dev.vars` and `.env`.
  - `DATABASE_URL`: Points to the local Postgres 18 instance (usually `localhost:5433`).
- **PowerShell Note**: When running commands via the CLI agent, avoid `&&`. Run commands sequentially.
- **Input Lag**: The CLI polls `/auth/cli/status` every 2 seconds during login.

---

## 🛠 Developer Commands

**Root Workspace:**
- `npm install`: Install all dependencies.
- `npm run build`: Build all packages and apps.
- `npm run lint`: Lint the entire project.
- `npm run format`: Format the entire project with Prettier.

**API (`apps/api`):**
- `npm run dev`: Start the Wrangler dev server.
- `npm run db:generate`: Generate Drizzle migrations.
- `npm run db:migrate`: Apply migrations to the DB.

**CLI (`apps/cli`):**
- `npm run dev`: Start the interactive REPL.
- `finlog <command>`: Run a single command (if symlinked/built).

---

## 📅 Next Steps
1. **PWA Scaffolding**: Initialize the React/Next.js frontend in `apps/pwa`.
2. **Offline Support**: Plan the client-side queue for the PWA.
3. **Advanced Insights**: Implement the `insights` logic in the API to provide spending trends.
