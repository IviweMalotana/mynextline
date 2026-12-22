# Decisions

The review asked what was decided rather than generated. These are the calls
that shaped whatsmynextline, and why.

## Metering lives in the audio route

`/api/deepgram/stream` checks the wallet before it opens the upstream stream,
stops forwarding when the balance is spent, and charges the seconds that
actually flowed when the stream closes. `/api/coach/end` only closes the session.

Anything else — trusting the client's duration, charging at `end` — can be gamed
by closing the tab. The audio route is the only place that can measure honestly,
so the money rule lives there.

## Every query is scoped by `companyId`

Session lookups, documents, chunks, payments and credits all filter on the
tenant from `requireUser()`. There is no row-level security in SQLite or
Postgres here, so the scope in the query is the security boundary. It is easy to
forget once; a regression is a data leak.

## One subscription per workspace

Paystack will happily create a second subscription on the same customer, so a
plan change could bill twice. Checkout now refuses a second subscription and
requires an explicit `switch=1` confirmation that disables the old one first.
Monthly → annual on the same tier counts as a change.

## Dunning instead of instant lockout

A failed renewal sets `paymentFailedAt` and keeps access for five days. The app
shows the stop date, links to Paystack's hosted card page, and asks Paystack to
email the same link. Access blocks only after the window. The alternative —
pausing on the first decline — loses customers to expired cards.

## Baton owns the webhook, whatsmynextline mirrors

Paystack has one webhook per mode and the account also bills Baton. Rather than
point the webhook at a router that both products depend on, Baton (the stable
service) receives every event and mirrors it here with the original signature.
whatsmynextline must never forward back; that loops. This route records everything
in `PaymentEvent`, which is the attribution ledger.

## Resend, not SMTP

Railway blocks outbound SMTP. That was proven from inside the container
(`Connection timeout`) while the same mailbox sent from a laptop. Email now goes
over Resend's HTTPS API, from a verified subdomain
(`notifications.bedifferentpackaging.com`), with replies routed to the real
mailbox. The SMTP path remains as a fallback for hosts that allow it.

## Rand prices on a founded ladder

Paystack South Africa settles in rand only, so the product is priced in rand:
R599 / R1,199 / R2,499 monthly, ten months for twelve annually. Provider cost is
about R0.24 per coached minute, so the founding prices hold roughly 68% / 60% /
52% at full usage. The struck-through anchor is the price after the founding
cohort; the ladder exists so the entry price is low without the product looking
cheap.

## No audio storage

Audio is streamed through the server to Deepgram and never written to disk. Only
the transcript and cues are kept. This is a product promise on the privacy page,
not an implementation detail.

## The coach is checked, not trusted

`src/lib/coaching/validate.ts` encodes the prompt's promises: at most two cues,
25 words, no repetition, and no number that is not in the call or the files.
`tests/coach.test.ts` and `scripts/coach-eval.ts` run fixtures through the real
coach turn and fail if a cue breaks them. The eval caught the fallback failing to
acknowledge an upset client; that rule was added and is now tested.

## Receipts and VAT wording

Every charge writes a `Payment` row, so receipts are a view over data we already
hold rather than a second integration. Prices are described as VAT-inclusive
across marketing, terms, billing and receipts, which is the current commercial
position even before VAT registration.

## What is deliberately not here

- No CRM, chatbot, or recorder surface. One job: the next line.
- No vector search. Retrieval is lexical on purpose; it is predictable, cheap and
  good enough for pricing sheets and objection notes.
- No team seats yet. One user per workspace keeps billing and limits simple.

## History has a clock, invoices do not

Transcripts are personal data and are deleted after a year by default
(`RETENTION_DAYS`); usage and the webhook ledger last two years. The purge runs
from `POST /api/cron/retention` with a bearer secret, and from
`npm run purge:retention` when no scheduler is available. The route fails closed
if `CRON_SECRET` is unset.

Self-serve deletion is deliberately not a cascade of everything. Documents,
transcripts, playbook, usage and the sign-in are destroyed, and any Paystack
subscription is stopped first. The company row is anonymised instead of deleted
so `Payment` history survives for accounting; the attribution ledger is kept but
unlinked. Deleting a workspace must never fail because Paystack is unreachable.

## Parsers get their own room

PDF and DOCX parsing runs in a worker thread with a 512 MB cap and a 20-second
timeout. That converts a hostile file from an outage into an error message.
While moving it, a real bug surfaced: Node pools small Buffers, and pdf-parse
passes the backing ArrayBuffer to pdf.js, so a one-page PDF below 8 KB produced
"bad XRef entry". The worker copies into an exact-size array; `tests/files.test.ts`
keeps a small generated PDF as the regression.

## Playbook button says "Save changes" (PB-LABEL-01)

The playbook editor saves in place, so "Save playbook" read like a create
action. The label is now "Save changes" — hard-coded in
`src/components/PlaybookForm.tsx`, since the app has no locale resource files
and a single source language. This is a label-only change: the save handler,
disabled state, position, styling and post-save messages are untouched, and no
other screen's save button was altered. Verified by screen review at the sprint
review; `tests/playbook-label.test.ts` guards the wording.
