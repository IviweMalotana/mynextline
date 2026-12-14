# whatsmynextline

**Live coaching for sales calls.** Upload what you sell, start the call, and the
next line appears while the client is still talking.

```
Files + playbook -> live transcript (Deepgram) -> coaching cue (DeepSeek)
-> objection handled -> transcript downloaded
```

This is a strict coaching app. It is not a CRM and not a chatbot. It listens to
the call, keeps the rep in the problem, and gives one or two lines to say now.

## What it does

- **Coach in the ear.** The microphone streams through the server to Deepgram.
  The transcript is speaker-labelled and live; the audio is never stored.
- **Reads your company.** Pricing sheets, product facts, objection notes. The
  coach uses those files for facts and never invents a number.
- **A playbook you control.** A Hormozi-inspired $100M-style default ships with
  discovery, objections and closing. Edit every line, or reset it.
- **One move at a time.** DeepSeek returns at most two cues, each a line the rep
  can say out loud, with a short reason.
- **Keeps the evidence.** Every call, line and cue is saved. Download the
  transcript as Markdown.
- **Trial with limits.** 60 coached minutes and 3 files, no card. The trial is
  enforced server-side.
- **Billing on Paystack.** Three rand-priced tiers with monthly and annual plans,
  a one-subscription-per-workspace guard, five-day dunning grace, refunds and
  cancellations from the console, and one-off minute top-ups.
- **Owner console.** `/admin` shows MRR, provider cost, margin, every workspace's
  minutes and payment history, the refund/cancel actions, and a ledger of
  payments split between this product and Baton.

## Stack

- Next.js 16 App Router (Turbopack), React 19, TypeScript, server actions and route handlers
- Prisma + SQLite locally, Postgres in production
- Self-contained auth: bcrypt + signed http-only JWT cookie
- Deepgram streaming (server-side audio bridge), DeepSeek for coaching
- Paystack recurring subscriptions and signed webhooks

## Quick start

```bash
npm install
cp .env.example .env       # AUTH_SECRET, DEEPGRAM_API_KEY, DEEPSEEK_API_KEY
npm run setup              # prisma db push + demo workspace
npm run dev                # http://localhost:3001
```

Demo workspace: `ada@northwind.test` / `password123`.

## Windows app

`desktop/release/whatsmynextline-Setup-0.1.0.exe` is a self-contained installer. It
bundles the Next.js server and a SQLite database, so it needs no host and no
Node. A packaged build opens the hosted service and signs in with your Sales
Assist account, so there are no keys to enter. **File → Use this PC (local
mode)** runs it offline instead: that asks for a Deepgram key (live transcripts)
and optionally a DeepSeek or Anthropic key (written cues), then serves
`http://127.0.0.1`. Local data and keys stay in `%APPDATA%\whatsmynextline`.

Build it with `npm run desktop:dist` (needs Node 22.12+). See `desktop/README.md`
for details and troubleshooting.

## Ask a customer question

`/app/sessions` starts a Q&A thread. Questions are answered only from uploaded
company files, and each answer shows the source passages it used. You can
download any thread, coached or Q&A, as Markdown.

## How the call works

1. **Files.** `/app/documents` stores the text of each company file and chunks it
   for retrieval.
2. **Playbook.** `/app/playbook` holds the coaching style. The default is
   Hormozi-inspired; the company owns it.
3. **Call.** `/app/coach` creates a session. The browser streams microphone
   audio to `/api/deepgram/stream`; final transcript segments go to
   `/api/coach/turn`.
4. **Cue.** The turn route stores the line, retrieves the most relevant company
   facts, reads the playbook, and asks DeepSeek for one or two cues. Tokens are
   recorded as usage.
5. **End.** `/api/coach/end` closes the call and adds the minutes to the
   workspace. The transcript downloads from `/api/sessions/[id]/transcript`.

## Trial, plans and cost

| Plan | Price | Minutes | Files |
| --- | --- | --- | --- |
| Free trial | R0 · 60 minutes | 60 | 3 |
| Closer | R599/mo (R5,990/yr) | 800 | 25 |
| Closer Pro | R1,199/mo (R11,990/yr) | 2,000 | 100 |
| Closer Elite | R2,499/mo (R24,990/yr) | 5,000 | 300 |

Prices are founding-cohort prices shown against a struck-through anchor
(R899 / R1,799 / R3,499) and include VAT. Usage is recorded per call (minutes,
tokens, estimated USD) and shown in the owner console. Minutes are charged from
the audio route, with a five-day grace period after a failed renewal. Top-ups are
one-off charges: 200 min R179, 500 min R399, 1,200 min R849.

At R20/$ the provider cost is about R0.24 per coached minute, so the founding
prices hold roughly 68% / 60% / 52% margin at full usage. Overage is a hard stop
with top-ups, not a surprise bill.

## Tests and evidence

```bash
npm test              # unit and fixture tests; no network, no database
npm run test:billing  # signed webhook payloads against a scratch database
npm run eval:coach    # coach fixtures, checked against the cue rules
npm run typecheck
npm run build
```

`npm test` covers the wallet and grace rules, plan normalisation, the rand
ladder, and the cue validator: at most two cues, 25 words, no repetition, and no
number that is not in the transcript or the company files.
`scripts/coach-eval.ts` runs six ordinary call fixtures through the real coach
turn and prints every cue; it exits non-zero if any breaks the rules. With an AI
key it exercises the model, without one the rule-based fallback.

`.github/workflows/ci.yml` runs all of the above on every push and pull request.

## Billing checks

```bash
# Drive the webhook with signed payloads and assert 29 outcomes
DATABASE_URL="file:./billing-selftest.db" npx prisma db push --skip-generate --accept-data-loss
DATABASE_URL="file:./billing-selftest.db" npx tsx scripts/billing-selftest.ts

# Compare Paystack against the database (read-only; exits non-zero on a mismatch)
DATABASE_URL="..." PAYSTACK_SECRET_KEY="sk_live_..." npx tsx scripts/reconcile-billing.ts
```

Legal pages live at `/terms`, `/privacy` and `/refunds`, and read `LEGAL_ENTITY`,
`LEGAL_EMAIL` and `LEGAL_JURISDICTION`.

## Owner portal

Set `PLATFORM_ADMIN_EMAILS` to a comma-separated allowlist. Those accounts can
open `/admin` to change a workspace plan, reset usage, grant minutes, refund,
cancel, and see MRR, provider cost, margin and the payment attribution ledger.
No one else can.

## Deploy

`vercel.json` / the Railway Dockerfile switch Prisma to Postgres, apply the
schema and build. Required variables are in `DEPLOY.md`.

## Checks

```bash
npm run typecheck
npm run build
```

## Desktop and Chrome

`desktop/` is a self-contained Windows app. The installer bundles a Next.js
standalone server and a local SQLite database. By default it opens the hosted
service, so a customer only signs in; **File → Use this PC (local mode)** asks
for API keys and then runs offline from `http://127.0.0.1`. Build it with
`npm run desktop:dist` (Node 22.12+). See `desktop/README.md` for details,
including the microphone setup and the log location.

`extension/` is a Chrome side-panel coach. It captures the active browser tab
plus the microphone, streams the mix to the existing coaching pipeline, and
shows live cues. See `extension/README.md`. It needs Chrome 116+ and a
long-lived server host (not Vercel).
