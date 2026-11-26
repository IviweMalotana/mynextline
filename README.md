# Sales Assist

**Answers from your company files.** Upload the decks, pricing sheets, security
FAQs and case studies. Ask the customer's question. Sales Assist answers from
those files, with a numbered citation for every claim.

```
Upload documents -> index passages -> ask the customer's question
-> retrieve the relevant passages -> answer with sources
```

This is a standalone app. It is not a Jira clone, a CRM or a generic chatbot. It
is the layer between the knowledge a company already has and the conversation a
salesperson is having right now.

## What it does

- **Uploads real files.** PDF, DOCX, TXT, Markdown, CSV, JSON and HTML. Up to
  12 MB each. The text is extracted and chunked; the original file is not kept.
- **Keeps a workspace.** Documents, conversations and answers are scoped to one
  company.
- **Answers the question in front of you.** Paste a customer message or ask one
  yourself. Follow-ups keep the earlier thread as context.
- **Cites every answer.** The reply carries numbered excerpts from the documents
  it used, so a colleague can check it in seconds.
- **Says when it does not know.** If the files do not contain the answer, it
  says what is missing instead of inventing a price, date, SLA or capability.
- **Works without a model key.** With no AI key it retrieves the best passages
  and assembles an answer from them. Add `ANTHROPIC_API_KEY` or
  `DEEPSEEK_API_KEY` for written prose.

## Where it came from

The conversation and grounded-suggestion pattern was extracted from the Laurel
call copilot in the BDP admin panel. The law-firm intake, Lawmatics sync, legal
playbooks and live call capture are deliberately not part of this app. Sales
Assist is a general company-knowledge assistant for sales conversations.

The old Lawmatics companion is kept under `tools/lawmatics-companion` for
reference only. It depends on the Laurel API that was removed from BDP, so it is
archived and excluded from the build and both deploy targets.

## Stack

- Next.js 14 App Router, TypeScript, React Server Components and server actions
- Prisma + SQLite locally, Postgres in production
- Self-contained auth: bcrypt + signed JWT session cookie (`jose`)
- PDF and DOCX parsing on the server (`pdf-parse`, `mammoth`)
- Lexical retrieval over the company's own passages. No embedding provider or
  vector database is required.
- Anthropic or DeepSeek for the written answer, with an extractive fallback

## Quick start

```bash
npm install
cp .env.example .env        # set AUTH_SECRET (and optionally a model key)
npm run setup               # prisma db push + seed the demo workspace
npm run dev                 # http://localhost:3001
```

Or with Bun:

```bash
bun install
bun run setup
bun run dev
```

### Demo workspace

The seed creates a fictional company, three documents and two conversations so
the product can be understood immediately:

| Role | Email | Password |
| --- | --- | --- |
| Owner | `ada@northwind.test` | `password123` |

Or press **Explore the demo** on the login page. The demo self-seeds if it does
not exist, so the button works on a fresh deployment.

## How it fits together

```
src/
  app/
    page.tsx                 public landing page
    (auth)/                  login + register
    app/                     authenticated shell
      page.tsx               overview
      documents/             upload + document list
      sessions/              conversations
      sessions/[id]/         thread, citations, composer
      settings/              workspace + model status
    actions/                 auth, documents, sessions
  components/                shell, sidebar, upload form, ask form
  lib/
    auth.ts                  sessions and password hashing
    db.ts                    Prisma client
    files.ts                 PDF/DOCX/text extraction and chunking
    retrieval.ts             lexical retrieval over company passages
    ai.ts                    Anthropic/DeepSeek answer + extractive fallback
    demo.ts                  demo company, documents and conversations
prisma/
  schema.prisma              company, user, document, chunk, session, message
  seed.ts                    demo workspace
```

The answer prompt is deliberately constrained: answer only from the numbered
excerpts, cite every claim, and say what is missing rather than invent it.

## Deploy

Sales Assist has no background worker and no browser runtime, so it can run on
Vercel with a Postgres database, or on a single Railway service with the
Dockerfile.

See **[DEPLOY.md](./DEPLOY.md)**.

## Checks

```bash
npm run typecheck
npm run build
```

`npm run build` is the full gate: Prisma client generation plus a production
Next.js build.
