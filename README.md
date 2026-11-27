# AI Task Agent

A task management dashboard with an AI assistant that can create, list, update and delete tasks for you, using Google Gemini's native function calling.

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, SQLite + Prisma, Zod and `@google/genai`.

## Features

- **Dashboard:** create, edit, complete and delete tasks; search; filter by priority and status; statistics.
- **Light / Dark / Auto themes**, remembered across visits, with no flash on load.
- **Responsive:** sidebar on desktop, drawer on mobile.
- **AI assistant:** chat panel that uses four tools (`get_tasks`, `create_task`, `update_task`, `delete_task`).
  - Every tool argument is validated with the same Zod rules as the REST API.
  - **The AI can never delete on its own:** `delete_task` only asks, and the task is deleted when you click **Delete** in the chat.
- **Mock mode:** an offline fake AI for development and tests. No API key, no network, no cost.

## Getting started

Requirements: Node.js 22 (see `.nvmrc`; with nvm run `nvm use`).

```bash
npm install                      # also generates the Prisma client (postinstall)
cp .env.example .env             # then keep only DATABASE_URL in .env
cp .env.example .env.local       # then keep only the AI settings in .env.local
npx prisma migrate dev           # creates prisma/dev.db with the Task table
npx prisma db seed               # optional: 4 sample tasks
npm run dev                      # http://localhost:3000
```

## Configuration

| Variable | File | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `.env` | SQLite file, e.g. `file:./prisma/dev.db` |
| `AI_MODE` | `.env.local` | `mock` (default, offline) or `live` (real Gemini calls) |
| `GEMINI_API_KEY` | `.env.local` | Key from [Google AI Studio](https://aistudio.google.com/apikey). Only needed in live mode |
| `GEMINI_MODEL` | `.env.local` | Default `gemini-3.5-flash-lite` (free-tier eligible) |

**Security:** none of these variables use the `NEXT_PUBLIC_` prefix, so Next.js never sends them to the browser. All Gemini code is in files that `import "server-only"`, so the build fails if browser code ever imports them. Restart `npm run dev` after editing env files.

**Free tier note:** Google states that content sent on the Gemini free tier may be used to improve its products. Don't send sensitive information while using a free-tier key.

### Mock (demo) mode

In mock mode the assistant is a small rule-based stand-in for Gemini. It replies naturally to greetings, "how are you", "what can you do", thanks and goodbyes. It also handles simple task requests by calling the real tools, for example "Add a high-priority task to learn React", "Show my pending tasks", "Mark learn React as done", "Delete the task about the dashboard". The chat shows "Demo mode"; the API response has `"mode": "mock"`.

For automated tests, these developer tags force specific behaviour:

- `[mock-tool:create_task {"title":"Try me","priority":"high"}]`: one tool call
- `[mock-tool:get_tasks {}] [mock-tool:update_task {"id":2,"completed":true}]`: two rounds
- `[mock-tool:delete_task {"id":2}]`: shows the delete confirmation card
- `[mock-error:quota]` (also `auth`, `forbidden`, `model`, `overloaded`, `timeout`): simulated Gemini errors

## Deployment (Vercel + Turso)

The public demo runs on **Vercel** (Next.js hosting, HTTPS, auto-deploys from GitHub `main`) with a hosted **Turso** database (SQLite-compatible, so the same schema and migrations work).

```
Browser ──HTTPS──► Vercel (Next.js: pages + /api route handlers, serverless)
                      ├──► Turso (libSQL database: tasks + rate-limit counters)
                      └──► Google Gemini API (server-side only)
```

**One-time setup**

1. Create a Turso database and a read/write token at [turso.tech](https://turso.tech).
2. Put `DATABASE_URL` (the `libsql://…` URL) and `DATABASE_AUTH_TOKEN` in `.env.production.local` (gitignored).
3. Apply the migrations: `npm run db:deploy`. Optionally add sample tasks:
   `npx tsx --env-file=.env.production.local prisma/seed.ts` (this replaces all tasks).
4. Import the GitHub repository in [Vercel](https://vercel.com/new), add the production environment variables (see `.env.example`), and deploy.

**Redeploying:** merge a verified branch into `main` and push. Vercel builds and deploys automatically. Pushing any other branch creates a preview deployment. If a change adds a migration, run `npm run db:deploy` **before** merging.

**Public demo protections:** per-visitor rate limits stored in the database (10 AI messages/minute and 100/day, 30 task changes/minute), a cap on the total number of tasks (`MAX_TASKS`), security headers, and visitor IPs stored only as salted hashes. The AI still can never delete a task without a human click.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next.js route types (`next typegen`), then runs `tsc --noEmit` |
| `npx prisma studio` | Browse and edit the database in the browser |
| `npx prisma db seed` | Reset the database to the sample tasks |
| `npm run db:deploy` | Apply migrations to the production (Turso) database |

## REST API

All errors use one shape: `{ "error": { "code", "message", "details"? } }`.

| Method and path | Description |
| --- | --- |
| `GET /api/tasks?completed=&priority=&search=` | List tasks (pending first, newest first) |
| `POST /api/tasks` | Create `{ title, description?, priority?, completed? }` → 201 |
| `GET /api/tasks/:id` | Get one task |
| `PATCH /api/tasks/:id` | Update any subset of fields |
| `DELETE /api/tasks/:id` | Delete; returns the deleted task |
| `POST /api/chat` | `{ messages: [{ role: "user" \| "assistant", content }] }` → `{ message, model, mode, toolCalls, pendingConfirmations }` |

## Project structure

```
app/
  page.tsx, layout.tsx, globals.css   UI shell, theme script, Tailwind
  api/tasks/…                         REST route handlers (thin wrappers)
  api/chat/route.ts                   AI agent endpoint
components/                           Dashboard, ChatPanel, dialogs, sidebar, theme switcher
lib/
  tasks.ts         task service: the only code that reads or writes tasks (Zod-validated)
  validation.ts    Zod schemas
  errors.ts        AppError + the standard error response shape
  prisma.ts        Prisma client (SQLite driver adapter)
  gemini.ts        Gemini client, mock/live switch, error translation (server-only)
  gemini-mock.ts   offline fake Gemini
  chat.ts          conversation engine + multi-round tool-calling loop
  agent.ts         agent instructions + the four task tools
  api-client.ts    browser-side fetch helpers
  theme.ts         Light / Dark / Auto theme logic
prisma/            schema, migrations, seed script
```
