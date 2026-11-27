# Sales Assist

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
- **Trial with limits.** 14 days, 60 coached minutes and 3 files. No card. The
  trial is enforced server-side.
- **Billing on Paystack.** Recurring plans are wired through Paystack plan codes.
  Prices in the UI are placeholders until the codes and keys are set.
- **Owner portal.** `/admin` shows every workspace, plan, minutes used, files,
  calls and estimated DeepSeek/Deepgram cost.

## Stack

- Next.js 14 App Router, TypeScript, server actions and route handlers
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

| Plan | Price | Minutes | Seats | Files |
| --- | --- | --- | --- | --- |
| Free trial | $0 for 14 days | 60 | 1 | 3 |
| Starter | $29/mo | 300 | 1 | 10 |
| Team | $79/mo | 1,000 | 5 | 50 |
| Agency | $199/mo | 3,000 | 20 | 200 |

Prices are placeholders. Usage is recorded per call (minutes, tokens, estimated
USD) and shown in the owner portal. Rates live in `src/lib/env.ts`.

## Owner portal

Set `PLATFORM_ADMIN_EMAILS` to a comma-separated allowlist. Those accounts can
open `/admin` to change a workspace plan, reset usage, and see estimated provider
cost. No one else can.

## Deploy

`vercel.json` / the Railway Dockerfile switch Prisma to Postgres, apply the
schema and build. Required variables are in `DEPLOY.md`.

## Checks

```bash
npm run typecheck
npm run build
```
