# Backprop

An adaptive tutor that takes you from linear algebra to building a small GPT
from scratch. Curriculum follows Karpathy's Zero-to-Hero arc.

Topics are taught with **authored, interactive lessons**: step-by-step MDX
with visuals you can manipulate (computational graphs you run forward and
backward, draggable function plots, a path over a surface for the
multivariable chain rule) and exercises that check themselves. Every answer,
hint and question is logged, and lessons are revised based on where the
learner struggles. Topics without lessons yet fall back to a bring-your-own-key AI chat
tutor, and every lesson has an optional "Ask about this step" helper.

See [`docs/LESSONS.md`](docs/LESSONS.md) for the lesson format and the adaptation loop.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind, MDX lessons
- Mafs and hand-built SVG for interactive math visuals, KaTeX for formulas
- Supabase (Postgres + Auth + RLS), Google OAuth only
- Drizzle ORM with hand-authored SQL migrations (`lib/db/migrations`)
- Vercel AI SDK with OpenAI / Anthropic / Google / OpenRouter adapters
- Pyodide for in-browser Python; Colab deep-link for full-fledged training

## Local setup

1. **Install Node 22 and pnpm 10**, then:
   ```sh
   pnpm install
   ```

2. **Create a Supabase project** at https://supabase.com.
   - In *Authentication → Providers*, enable **Google** and paste the OAuth
     credentials from the [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
   - Add the redirect URL `http://localhost:3000/auth/callback` (and the
     deployed URL once you have one).

3. **Copy env vars:**
   ```sh
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL` from your Supabase project
   settings.

4. **Apply the schema:**
   ```sh
   for f in lib/db/migrations/0*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done
   ```
   (Drizzle-kit can also push, but the initial migration includes
   `auth.users` foreign keys and RLS policies that are easier to read in raw
   SQL.)

5. **Run the app:**
   ```sh
   pnpm dev
   ```

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Start the Next.js dev server |
| `pnpm build` | Production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest unit suite |
| `pnpm test:e2e` | Playwright e2e suite |
| `pnpm db:generate` | Drizzle: generate a migration from schema diff |
| `pnpm db:migrate` | Drizzle: apply pending migrations |

## Keeping the database awake

Supabase free-tier projects pause after about a week without database traffic.
`GET /api/cron/keepalive` runs a tiny query. `vercel.json` schedules it
every 3 days via Vercel Cron, about 10 calls a month.
`.github/workflows/keepalive.yml` is an optional backup that runs Monday and
Thursday. Set `CRON_SECRET` in the Vercel project env (Vercel Cron sends
it as a Bearer token automatically). For the GitHub backup, add a repo variable
`KEEPALIVE_URL` and a repo secret `CRON_SECRET`.

## Privacy

API keys (Phase C) are stored in browser `localStorage` only — never persisted
on the server. Tutor messages and lesson activity are stored as plain text
(protected by row-level security, not encrypted) so lessons can be adapted;
the chat UI warns not to share anything sensitive. A one-click delete in
`/settings/data` removes all user rows and the Supabase auth user. Full
policy lives at [`docs/PRIVACY.md`](docs/PRIVACY.md) once Phase D ships.

## License

Personal project — no license declared yet.

