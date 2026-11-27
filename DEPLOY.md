# Deploying Sales Assist

Sales Assist is a standard Next.js app with a Postgres database. There is no
background worker and no Chromium, so either of these shapes works.

## Shape A - Vercel (recommended)

1. Push this repo to GitHub.
2. In Vercel, **Add New â†’ Project â†’ Import Git Repository** and pick
   `sales-assist`.
3. Framework preset: **Next.js**. Leave the build command alone; `vercel.json`
   switches Prisma to Postgres, generates the client, applies the schema and
   builds.
4. Add environment variables for Production, Preview and Development:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | a Postgres connection string |
   | `AUTH_SECRET` | `openssl rand -hex 32` |
   | `APP_URL` | the public URL |
   | `ANTHROPIC_API_KEY` | optional |
   | `DEEPSEEK_API_KEY` | optional |
   | `SEED_DEMO` | optional, `false` for a private install with no demo |

5. Deploy. The first build applies the schema.

Vercel Postgres, Neon or Supabase all work. Sales Assist only uses ordinary
Postgres tables; it does not require pgvector.

## Shape B - one Railway service

1. New Railway project from this repo.
2. Add PostgreSQL.
3. Set `DATABASE_URL` to the Postgres plugin variable, plus `AUTH_SECRET`,
   `APP_URL` and (optionally) a model key.
4. Railway uses the `Dockerfile` and `railway.json`. The start script applies the
   schema, seeds the demo (unless `SEED_DEMO=false`) and starts Next.js.

## Environment contract

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres in production. SQLite is local only. |
| `AUTH_SECRET` | yes | Long random string. Signs session cookies. |
| `APP_URL` | yes | Public HTTPS URL. |
| `ANTHROPIC_API_KEY` | optional | Written answers with citations. |
| `ANTHROPIC_MODEL` | optional | Defaults to a Sonnet model. |
| `DEEPSEEK_API_KEY` | optional | Alternative text provider. |
| `DEEPSEEK_MODEL` | optional | Defaults to `deepseek-flash`. |
| `DEEPGRAM_API_KEY` | recommended | Live call transcription. Server-side only. |
| `DEEPGRAM_MODEL` | optional | Defaults to `nova-3`. |
| `PLATFORM_ADMIN_EMAILS` | recommended | Comma-separated allowlist for `/admin`. |
| `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` | optional | Recurring billing. |
| `PAYSTACK_PLAN_STARTER` / `_TEAM` / `_AGENCY` | optional | Paystack plan codes. |
| `TRIAL_DAYS` / `TRIAL_MINUTES` / `TRIAL_DOCS` | optional | Free-trial limits (14 / 60 / 3). |
| `DEEPSEEK_USD_PER_MTOK_IN` / `_OUT` / `DEEPGRAM_USD_PER_MIN` | optional | Owner-portal cost estimates. |
| `SEED_DEMO` | optional | Defaults to `true` on the Docker start path. |

No model key is required. Without one, the app returns the best passages and
assembles an answer from them.

## Local production check

```bash
npm ci
npx prisma generate
npx prisma db push
npm run build
npm start
```
