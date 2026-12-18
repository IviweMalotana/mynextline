# AGENTS.md

whatsmynextline is one Next.js 16 App Router app (Turbopack, React 19, TypeScript, Prisma, server actions) for live sales-call coaching. The live path is browser mic -> `/api/deepgram/stream` -> Deepgram -> `/api/coach/turn` -> DeepSeek cues. The other mode answers customer questions from uploaded files at `/app/sessions`. There is no worker, CRM or chatbot surface.

## Commands

- `npm install`, then `cp .env.example .env` (PowerShell: `Copy-Item .env.example .env`).
- `npm run setup` - `prisma db push` plus an idempotent demo seed. Run after schema changes or to repair the local DB.
- `npm run dev` - serves on `http://localhost:3000` unless `PORT` is set, even though README and `APP_URL` say 3001. Use `PORT=3001 npm run dev` when the port must match.
- `npm run typecheck` - fast TS check.
- `npm test` - unit and fixture tests (`node --import tsx --test tests/*.test.ts`). No network or database.
- `npm run test:billing` - drives the real webhook with signed payloads against a scratch database (push the schema first).
- `npm run eval:coach` - runs the coach fixtures through the real coach turn and validates the cue rules; exits non-zero on a bad cue.
- `npm run purge:retention` - deletes transcripts, usage and ledger rows past their windows; `POST /api/cron/retention` does the same with `Authorization: Bearer $CRON_SECRET`.
- `npm run build` - runs `prisma generate`, then the production build. This is the full verification step. There is no lint script; do not invent `npm run lint`.
- Regenerate the Prisma client after schema edits: `npm run prisma:generate`.
- Desktop shell: `npm run desktop:install` once, then `npm run desktop:dev` with the web app running on :3000. `npm run desktop:dist` builds `desktop/release/whatsmynextline-Setup-*.exe`. Desktop builds need Node 22.12+ (Electron's requirement), and the NSIS target is Windows-first.

Windows: `npm start` embeds POSIX `${PORT:-3000}` and will not expand in cmd/PowerShell; use `npx next start -p 3000`. `scripts/*.sh` need bash (Git Bash/WSL); Docker and Vercel supply it.

Use npm. The Dockerfile runs `npm ci` against `package-lock.json`, so keep that lockfile in sync if dependencies change (`bun.lock` also exists in the repo).

## Data and tenancy

- `prisma/schema.prisma` is committed with `provider = "sqlite"`. Production builds run `scripts/db-provider.sh postgresql`, which sed-edits the schema. Running that locally rewrites the tracked file; switch it back with `scripts/db-provider.sh sqlite` before committing.
- There is no `prisma/migrations` directory. Schema changes ship with `prisma db push` locally and in `vercel.json`, `Dockerfile` and `scripts/start.sh`.
- Every tenant query must filter by `companyId` from `requireUser()` / `getCurrentUser()`. There is no row-level security. Route handlers and server actions each re-authenticate; `/app` pages also rely on the layout guard.
- `Message.role` is a free string, not an enum: Q&A uses `user` / `assistant`; live coaching writes transcript lines as `client` and stores cues as JSON in an `assistant` message. The schema comment is stale.
- Original uploads are not stored, only extracted text and `DocumentChunk` rows. Formats and limits live in `src/lib/files.ts` and `src/app/actions/documents.ts` (12 MB file, 15 MB server-action body).
- Usage periods roll every 30 days, not calendar months (`src/lib/meter.ts`). The minute wallet is `monthlyMinutes + carryOverMinutes + bonusMinutes - minutesUsed`. Minutes are charged only by the audio route (`/api/deepgram/stream`) from the seconds that actually streamed, so `/api/coach/end` must not charge them again. Plan and credit changes go through `src/lib/meter.ts`; file limits are enforced in `uploadDocument`.
- Plans are one user per workspace: trial, closer, closer_pro, closer_elite (`src/lib/plans.ts`). Everything is priced in rand (`price`, `listPrice`, `priceYear`; Paystack South Africa settles in ZAR only), with founding-cohort prices shown against a struck-through anchor; annual prices are ten months for twelve. `paused` is a status, not a plan. Legacy plan ids (starter/team/agency, warmup…overtime) are normalised by `normalizePlanId`. `usageState()` in `src/lib/billing.ts` turns a company row into the wallet the UI and the gates read.
- The owner console (`/admin`) is the revenue/spend view: MRR, provider cost, margin, per-workspace minutes and flags for negative margin, low balance and 14-day silence. Support credits are granted there, not by editing the database.
- Billing is server-verified: `/api/billing/callback` verifies the transaction with Paystack before granting a plan, `/api/paystack/webhook` owns renewals, and `Payment` rows exist so `/admin` can refund or cancel without the dashboard. A refund pauses the workspace; a cancellation sets `cancelAtPeriodEnd` and `rollPeriod` pauses it when the paid period ends. A workspace may hold only one subscription: changing plan requires `?switch=1`, which disables the old subscription before the new one is created. A failed renewal sets `paymentFailedAt` and keeps access for `GRACE_DAYS` (5); `usageState()` blocks after that, and `/api/billing/manage` redirects to Paystack's hosted card-update page. Manual console actions are recorded in `AdminAudit`.
- Paystack has one webhook URL per mode and the account also bills Baton, so Baton owns the webhook and mirrors every verified event to `/api/paystack/webhook` here with the original signature. This route must never forward back to Baton (that loops): it handles events whose plan code is ours, whose `metadata.companyId` exists here, or whose reference matches a recorded Payment; everything else is recorded as Baton's (`status: "mirrored"`) in `PaymentEvent`. That table is the attribution ledger shown in the console.
- `scripts/billing-selftest.ts` drives the real webhook with signed payloads against a scratch database; `scripts/reconcile-billing.ts` compares Paystack with the database. Run both before and after billing changes.
- `/terms`, `/privacy` and `/refunds` are static pages that read `LEGAL_ENTITY`, `LEGAL_EMAIL` and `LEGAL_JURISDICTION`.

## Architecture

- Next.js 16: `cookies()`, `headers()`, `params` and `searchParams` are async and must be awaited. The build runs on Turbopack and must not depend on network fetches (Google Fonts were removed for this reason). File parsers live in top-level `serverExternalPackages`.
- `src/app/(auth)` = login/register, `src/app/app` = authenticated product, `src/app/admin` = owner portal, `/` = marketing page.
- Mutations are server actions in `src/app/actions/*`. Streaming, webhooks, checkout and transcript downloads are route handlers in `src/app/api/*`. Most pages are `force-dynamic`.
- Auth is a signed http-only JWT cookie (`whatsmynextline_session`). Admin access is the `PLATFORM_ADMIN_EMAILS` allowlist, not a role.
- Retrieval in `src/lib/retrieval.ts` is lexical over chunks by design. Do not add embeddings or pgvector for relevance tweaks.
- AI works without keys: Q&A falls back Anthropic -> DeepSeek -> extractive; coaching falls back DeepSeek -> Anthropic -> rule-based cues. Keep the keyless demo working end to end.
- Prompts require answers grounded only in supplied excerpts, no invented prices/capabilities, and British spelling. Preserve those constraints when editing `src/lib/ai.ts` or `src/lib/coaching/coach.ts`.
- The Deepgram proxy must stay `runtime = "nodejs"` and forwards the request stream with `duplex: "half"`; keep the coach routes on Node too. PDF/DOCX parsing depends on `serverComponentsExternalPackages` in `next.config.js`; the PDF parser is imported via `pdf-parse/lib/pdf-parse.js`.

## Desktop and Chrome

- `desktop/` is a separate Electron package, not part of the Next build; Docker and Vercel ignore it. The installer is self-contained: it bundles a Next standalone server (`desktop/server/`, generated) plus a local SQLite database, and Electron spawns `resources/server/server.js` with `ELECTRON_RUN_AS_NODE`. It is not a thin client any more, but it still must not ship repo secrets: keys come from the first-run setup window, encrypted with `safeStorage`.
- `scripts/build-desktop-server.mjs` produces the bundle: it forces the Prisma provider to sqlite, builds with `DESKTOP_BUILD=1` (`output: "standalone"`), copies `.next/static`, `public/`, the Prisma engine and the PDF/DOCX parsers, and writes an empty `template.db`.
- There are no migrations for the desktop database. `src/lib/local-schema.ts` adds columns introduced after a user's database was created, called from `instrumentation.ts` when `LOCAL_EDITION=1`. Add an entry there whenever a nullable column is added to a model the local app reads.
- `desktop/package.json` copies the bundle via `extraResources` using `from: "."` + `filter: ["server/**"]`. Do not change it to `from: "server"`: electron-builder refuses to copy a root `node_modules` directory, which silently strips Prisma from the installer.
- The shell resolves modes from `SALES_ASSIST_URL` (remote), a saved remote URL, `SALES_ASSIST_LOCAL=1`, then dev `localhost:3000` for unpackaged runs and local mode for packaged ones. Local mode sets `COOKIE_SECURE=false`, `LOCAL_EDITION=1` and generous trial limits. Plain HTTP is allowed only for localhost.
- The desktop live-audio path depends on Chromium's streaming `fetch` request body. Do not replace it with a WKWebView/Tauri shell without changing the transport.
- `extension/` is a Chrome 116+ side-panel coach. It captures the active tab plus the microphone with `tabCapture` + an offscreen `AudioContext`, and renders cues in its own side-panel UI. The app still cannot be iframed because `next.config.js` sets `X-Frame-Options: DENY` and `frame-ancestors 'none'`.
- The extension authenticates with the `whatsmynextline_session` JWT as a bearer token. `getCurrentUserFromRequest` in `src/lib/auth.ts` checks `Authorization` first, then the cookie. Coach API routes add CORS for `chrome-extension://` origins via `src/lib/http.ts`; `/api/coach/session` is the JSON session-creation endpoint.

## Environment and deploy

- `.env.example` is the env contract; `DEPLOY.md` has per-platform details. Required: `DATABASE_URL`, `AUTH_SECRET`, `APP_URL`. AI, Deepgram and Paystack keys are optional and degrade gracefully.
- Vercel (`vercel.json`) and Docker/Railway (`Dockerfile`, `railway.json`, `scripts/start.sh`) switch Prisma to Postgres, apply the schema and build. `scripts/start.sh` also seeds unless `SEED_DEMO=false`, then starts Next on `$PORT`.
- Demo workspace: `ada@northwind.test` / `password123`.
- `tools/lawmatics-companion` is archived, not part of the app, and excluded from Docker/Vercel uploads. Do not build, lint or fix it.

Do not commit `.env`, `*.db`, `.next`, `.shots` or `build.log`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
