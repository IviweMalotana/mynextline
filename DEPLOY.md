# Deploying whatsmynextline

whatsmynextline is a standard Next.js app with a Postgres database. There is no
background worker and no Chromium, so either of these shapes works.

## Shape A - Vercel (recommended)

1. Push this repo to GitHub.
2. In Vercel, **Add New â†’ Project â†’ Import Git Repository** and pick
   `whatsmynextline`.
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

Vercel Postgres, Neon or Supabase all work. whatsmynextline only uses ordinary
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
| `DEEPSEEK_USD_PER_MTOK_IN` / `_OUT` / `DEEPGRAM_USD_PER_MIN` | optional | Owner-console cost estimates. |
| `USD_TO_ZAR` | optional | Conversion for console margin, default 20. |
| `LEGAL_ENTITY` / `LEGAL_EMAIL` / `LEGAL_JURISDICTION` | optional | Shown on `/terms`, `/privacy`, `/refunds`. |
| `SEED_DEMO` | optional | Defaults to `true` on the Docker start path. |

No model key is required. Without one, the app returns the best passages and
assembles an answer from them.

## Paystack setup

Billing needs six plans created in the Paystack dashboard (test or live mode),
then their codes copied into the environment.

| Plan | Amount | Interval | Env |
|---|---|---|---|
| Closer | R599 | monthly | `PAYSTACK_PLAN_CLOSER` |
| Closer Pro | R1,199 | monthly | `PAYSTACK_PLAN_CLOSER_PRO` |
| Closer Elite | R2,499 | monthly | `PAYSTACK_PLAN_CLOSER_ELITE` |
| Closer | R5,990 | annually | `PAYSTACK_PLAN_CLOSER_ANNUAL` |
| Closer Pro | R11,990 | annually | `PAYSTACK_PLAN_CLOSER_PRO_ANNUAL` |
| Closer Elite | R24,990 | annually | `PAYSTACK_PLAN_CLOSER_ELITE_ANNUAL` |

Dashboard steps:

1. **Plans** → create the six plans above. The plan amount is what the customer is
   charged; the app never sends an amount for subscriptions.
2. **Settings → API Keys & Webhooks** → set the webhook URL to the Baton
   endpoint (`https://baton-production-*.up.railway.app/api/webhooks/paystack`).
   Baton owns the shared account's webhook; set
   `PAYSTACK_FORWARD_WEBHOOK_URL=https://your-app.example.com/api/paystack/webhook`
   on the Baton service so every verified event is mirrored here. whatsmynextline
   records non-Sales events as `mirrored` and never forwards them back.
3. Copy the secret key into `PAYSTACK_SECRET_KEY` and each plan code into the six
   variables. `APP_URL` must be the public origin: it is used for the checkout
   callback (`/api/billing/callback`).
4. Run one test charge. The callback verifies the transaction with Paystack
   before granting the plan, and the webhook records the `charge.success`.

Refunds and cancellations are issued from `/admin`, not the dashboard, so the
payment record and the workspace stay in sync. A refund pauses the workspace; a
cancellation keeps access until the paid period ends.

## Backups and retention

Two layers, because one is not enough:

1. **Railway volume backups.** Open the Postgres service in Railway and check the
   Backups tab. Enable the daily schedule if the plan offers it.
2. **Off-platform dumps.** Run the backup script somewhere with the PostgreSQL
   client installed and the production `DATABASE_URL`:

   ```bash
   DATABASE_URL="postgresql://..." BACKUP_DIR=/backups node scripts/backup-db.mjs
   ```

   It writes a compressed `pg_dump` and deletes dumps older than
   `BACKUP_RETENTION_DAYS` (default 30). Store the output off Railway — another
   provider, object storage or an encrypted disk. A backup on the same volume as
   the database is not a backup.

   Restore with
   `pg_restore --clean --no-owner --no-privileges -d "$DATABASE_URL" <file>`.

Retention, as stated in `/privacy`: transcripts and files until deleted, billing
records for as long as tax law requires, logs 30 days, backups 30 days rolling.

## Billing checks

Run the self-test against a scratch database. It drives the webhook with signed
payloads and asserts subscription, renewal, dunning, top-ups, refunds,
cancellation, attribution and signature checks:

```bash
DATABASE_URL="file:./billing-selftest.db" npx prisma db push --skip-generate --accept-data-loss
DATABASE_URL="file:./billing-selftest.db" npx tsx scripts/billing-selftest.ts
```

Reconcile Paystack against the database (read-only, exits non-zero on a
mismatch). Run it after any billing incident, or on a schedule:

```bash
DATABASE_URL="..." PAYSTACK_SECRET_KEY="sk_live_..." npx tsx scripts/reconcile-billing.ts
```

## Backups

Railway's own Postgres backups need the Pro plan. On Hobby, the `Database
backup` workflow takes a nightly `pg_dump` and encrypts it before uploading the
artifact (artifacts of a public repository are downloadable by anyone, so the
passphrase is the protection). It needs two repository secrets:

- `DATABASE_PUBLIC_URL` — enable a TCP proxy on the Postgres service, copy the
  public connection string.
- `BACKUP_PASSPHRASE` — `openssl rand -hex 32`; keep a copy somewhere safe,
  because a lost passphrase means a lost backup.

Restore:

```bash
gpg --decrypt backup.dump.gpg > backup.dump
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname "$DATABASE_URL" backup.dump
```

Artifacts are kept 30 days. Download one to your own machine occasionally; an
artifact that only exists in GitHub is not a backup strategy.

## Local production check

```bash
npm ci
npx prisma generate
npx prisma db push
npm run build
npm start
```

## Windows desktop release

The desktop installer is a different distribution path. It bundles its own
server and SQLite database, but a packaged build opens the hosted service by
default, so a customer signs in with the account they already pay for and needs
no API keys. Local mode (BYO Deepgram and model keys, data on that PC) is under
**File → Use this PC (local mode)**.

```bash
npm install                 # once
npm run desktop:install     # once, installs Electron
npm run desktop:dist        # builds desktop/server, then the NSIS installer
```

Output: `desktop/release/SalesAssist-Setup-<version>.exe`.

Before sharing the installer:

1. Sign it, or expect SmartScreen warnings. electron-builder reads `CSC_LINK`
   and `CSC_KEY_PASSWORD`. `/download` explains "More info → Run anyway" until
   then.
2. Smoke test `desktop/release/win-unpacked/whatsmynextline.exe`: it opens the
   hosted sign-in page, and **File → Use this PC** serves
   `http://127.0.0.1:43123` after keys are entered and quits cleanly.
3. Check `%APPDATA%\whatsmynextline\server.log` if local mode fails to start.
4. Set `DOWNLOAD_URL` on the host to the published installer so `/download`
   shows the button.

The desktop bundle is generated from the same source but with
`DESKTOP_BUILD=1` (standalone output) and `LOCAL_EDITION=1` (no plan limits).
Do not ship a build made by `npm run build` alone; it lacks the standalone
server and the Prisma engine that the installer needs.

