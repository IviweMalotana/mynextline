# Decisions

The review asked what was decided rather than generated. These are the calls
that shaped Sales Assist, and why.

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

## Baton owns the webhook, Sales Assist mirrors

Paystack has one webhook per mode and the account also bills Baton. Rather than
point the webhook at a router that both products depend on, Baton (the stable
service) receives every event and mirrors it here with the original signature.
Sales Assist must never forward back; that loops. This route records everything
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
