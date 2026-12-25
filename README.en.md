<p align="center">
  <img src="./public/brand/mindaitutor-cover-logo.svg" alt="MindAiTutor" width="280" />
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3FCF8E?logo=supabase&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white">
  <img alt="Deploy" src="https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel&logoColor=white">
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/badge/License-MIT-green"></a>
</p>

<p align="center"><a href="./README.md">繁體中文</a> ｜ English (this file)</p>

A teaching-management platform for teachers: lessons, digital games, AI-generated quizzes, student management, a calendar, live in-class interaction, and analytics — with support for multiple teachers sharing one workspace. The frontend is Next.js (App Router); the database, auth, and realtime layer run entirely on Supabase. A separately-deployed game engine sub-project (`game-engine/`) is mounted under `/games` on the same domain via a Vercel Multi-Zones rewrite.

For the system architecture (how the parts fit together, who can read and write what, and how database changes and deploys work), see [`docs/architecture.md`](./docs/architecture.md) (Traditional Chinese).

## Project layout

This is a monorepo with two independently-deployed Next.js projects:

```
mind-ai-tutor/
├── app/            # Main app (teacher-facing) - App Router pages and API routes
│   ├── components/ #   Shared React components (ui/ holds the shadcn-style primitives)
│   ├── contexts/   #   React contexts (language, events)
│   └── hooks/      #   Shared hooks
├── lib/            # Non-UI shared logic: Supabase clients, Gemini, translations, export helpers
├── types/          # Type definitions (generated Supabase types, third-party declarations)
├── supabase/       # All database SQL, see "Database setup" below
│   ├── migrations/ #   Newer incremental migrations (timestamp-prefixed)
│   └── scripts/    #   Older SQL run by hand in the SQL editor, plus their tests
├── public/         # Static assets (brand images, fonts, pdf.js worker, models)
├── docs/           # Architecture, database reference, feature docs (index: docs/README.md)
├── loadtest/       # Load tests: a class reading questions, answering and asking the AI tutor at once (see loadtest/README.md)
├── .github/        # CI: type-check, tests, build, game template snapshot diffs
├── proxy.ts        # App-wide auth gate
├── next.config.ts  # Security headers (CSP, etc.) + the /games Multi-Zones rewrite
└── game-engine/    # Independently-deployed game engine sub-app, see game-engine/README.md
```

`game-engine/` is a fully separate Next.js project - its own Vercel project, its own domain, `basePath` set to `/games`. This app's `next.config.ts` `rewrites()` proxies `mindaitutor.com/games/*` to it, so it reads as one site to students; each side has its own `package.json`, deploy pipeline, and env vars. See [`game-engine/README.md`](./game-engine/README.md) for details.

## Core features

- **Auth**: email/password, Google OAuth, forgot/reset password, Supabase Auth
- **Students and classes**: roster, classes, assigning digital games to a class (class-specific links), attendance and assignments
- **Lessons**: create and edit teaching content
- **Digital Games**: a data-driven game engine (3D map, 8 visual templates with their own soundtracks, the Ellis AI tutor) - level content, order, the AI tutor's prompt, and rewards are all configured from the teacher app, no engine code changes needed; answers are checked server-side
- **AI Quiz**: Gemini-generated quizzes, practice exercises, and learning analysis, with shareable public links for students to take them
- **Live Session**: a teacher runs a live class - slides (with dual-screen projection and pen tools) plus polls/Q&A/live reactions; students join with a code, no account needed; classes can be recorded, with AI-written notes afterwards
- **Classroom tools**: a class timer and a random presentation order, ready to project full screen
- **Events**: a calendar with tag/status/priority filters
- **Activities**: system notifications and change history
- **Reports**: where the class is in each game, each student's completion and learning timeline, AI tutor conversations (including lessons not yet completed), AI learning analysis
- **Team Workspace**: an account can create or join one workspace to share lessons and events with other teachers; pre-existing data is not shared automatically - a teacher opts in per resource
- **Admin**: an admin-only back office
- **i18n**: Traditional Chinese / English
- **Responsive**: separately-tuned mobile and desktop navigation/layout

## Tech stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Game 3D**: three.js, React Three Fiber (`game-engine/` only)
- **UI**: Tailwind CSS 3, Radix UI (shadcn/ui-style components), lucide-react icons
- **Backend/DB**: Supabase (Postgres + Auth + Row Level Security + Realtime)
- **AI**: Google Gemini (`@google/genai`), called server-side only - the API key never reaches the browser
- **State**: React Context, TanStack Query
- **Data viz**: Recharts
- **Document export**: PDF (html2pdf.js), DOCX (docx), PPTX (built with JSZip, see `lib/powerpoint.ts`), Excel (exceljs)
- **Testing**: Vitest + Testing Library
- **Deployment**: Vercel (this app and `game-engine/` deployed as separate projects)

## Getting started

### Prerequisites

- Node.js **24.x** (see `engines` in `package.json`)
- npm (the repo ships a `package-lock.json`, not a yarn/pnpm lockfile)
- A Supabase project

### Install

```bash
git clone <repository-url>
cd mind-ai-tutor
npm install
```

### Environment variables

There's no `.env.example` in the repo right now - create `.env.local` yourself at the project root with what you need:

```bash
# Supabase (required)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server-side only, e.g. /api/team/invite sending invite emails

# Gemini AI (needed for AI Quiz / learning analysis / etc.)
GEMINI_API_KEY=
GEMINI_MODEL=                   # optional, falls back to a built-in default
GEMINI_IMAGE_MODEL=             # optional, used for game cover generation

# Digital Games sub-app (game-engine/)
NEXT_PUBLIC_GAME_ENGINE_URL=    # domain the teacher app's "Start Game" button links to
GAME_ENGINE_ORIGIN=             # optional, the /games rewrite target; defaults to production if unset

# Optional
AI_GAME_COVERS_ENABLED=         # whether AI game-cover generation is enabled
LIVE_PREVIEW_DIR=
```

`SUPABASE_SERVICE_ROLE_KEY` bypasses RLS entirely - never prefix it with `NEXT_PUBLIC_` and never let it reach a client component.

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Tests and checks

```bash
npm test              # vitest run
npx tsc --noEmit -p . # TypeScript type-check
npm run lint           # ESLint (run npm run lint separately inside game-engine/)
npm run build          # production build
```

## Database setup

All SQL lives under `supabase/` and is **run manually in the Supabase SQL editor** (there's no Supabase CLI deploy wired up). Each migration's PR says whether to apply it before or after deploying; the rules are in [`docs/architecture.md`](./docs/architecture.md).

- `supabase/migrations/` - every new schema change goes here, named with a timestamp prefix (e.g. `20261002020000_add_learning_analysis_reports.sql`) and applied in filename order.
- `supabase/scripts/` - the older SQL. Each file is written to be idempotent (`create table if not exists`, `create or replace function`, `drop policy if exists` followed by `create policy`, and so on). Files like `inspect_*.sql` and `set_user_admin.sql` are query/maintenance tools, not schema changes.

The `supabase/scripts/` files behind the current core tables (profiles, students, events, team workspaces, etc.) include:

- `create_profiles_table.sql`, `create_missing_tables.sql` - base tables
- `add_owner_scoping_*.sql`, `fix_*_rls.sql` - Row Level Security per table
- `add_team_workspaces.sql`, `add_team_scoping_events.sql`, `fix_team_function_privileges.sql` - team co-editing
- `add_live_sessions.sql`, `add_live_session_phase2.sql` - Live Session
- `add_ai_quizzes.sql`, `add_ai_quiz_sharing.sql` - AI Quiz
- `add_public_game_manifest.sql`, `add_game_cover_*.sql` - the digital games engine (read by `game-engine/`)
- `harden_game_student_data.sql`, `fix_ux_review_findings.sql` - security hardening

The `.test.ts` files in `supabase/scripts/` are Vitest tests for their matching SQL file (they run the SQL in an in-memory PGlite database, not against a real project) - e.g. `supabase/scripts/add_live_sessions.test.ts`.

## Deployment

The main app and `game-engine/` are **two separate Vercel projects**:

1. Main app (this folder): Root Directory left blank; `vercel.json` carries a baseline set of security headers, and the fuller CSP etc. lives in `next.config.ts`'s `headers()`.
2. `game-engine/`: Vercel Root Directory set to `game-engine/`, `basePath` set to `/games`, its own domain.

The main app's `next.config.ts` `rewrites()` proxies `/games/*` to `GAME_ENGINE_ORIGIN` (defaults to the production game-engine URL if unset), so the two separate Vercel deployments read as one site to users.

## Documentation

The docs index is [`docs/README.md`](./docs/README.md):
- Reference docs describing the current system: architecture, database, game engine.
- Feature docs and setup steps: team workspaces, live-class projection, game covers, email templates.
- `docs/history/`: past change notes and acceptance reports, frozen at the time they were written.

Read the matching doc before changing a feature, and update it with your change.

## License

[MIT License](./LICENSE).
