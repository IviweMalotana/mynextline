# Security

What was fixed after the 10 December 2026 audit, what remains, and how to check.

## Fixed

| Finding | Change |
|---|---|
| S-01 `AUTH_SECRET` default | No default. Production refuses to start with a secret shorter than 32 characters (`src/instrumentation.ts` and `auth.ts`). The desktop app already generates a random secret per install. |
| S-02 7-day bearer token, no revocation | JWTs carry `sessionVersion` and an audience. Web sessions are `aud: sales-assist:web`; the extension gets its own **2-hour** `aud: sales-assist:extension` token from `POST /api/extension/token`. Logout bumps the version, so every device and extension token stops working. Cookie tokens cannot be used as bearer tokens. |
| S-03 any extension origin | CORS allows only IDs in `EXTENSION_IDS` (comma-separated). `Origin: null` is refused. No wildcard. |
| S-05 parsing and prompt injection | Extracted text is capped at 1 MB, chunks at 2,000, uploads rate-limited to 10/hour per workspace, and both prompts state that files and transcripts are untrusted data whose instructions must be ignored. |
| S-06 unthrottled coaching turns | One turn per 1.5 s and 20 per minute per workspace; text capped at 2,000 chars; only `coach` sessions accept turns. |
| S-07 plaintext desktop keys | The desktop refuses to save keys when Windows secure storage is unavailable, instead of writing `plain:` values. |
| S-08 SSO replay | Each accepted ticket is hashed into `SsoRedemption`; a second use is rejected. |
| S-09 billing amounts | The callback and webhook reject a charge whose amount does not match the plan price, and a top-up whose amount does not match the pack. Malformed metadata no longer throws. |
| S-10 admin money actions | Refunds and credit grants require the admin's password again (step-up), on top of the allowlist and audit row. |
| S-11 standalone server bind | The desktop build pins `server.js` to `127.0.0.1` even when started by hand. |
| S-12 local cross-origin POSTs | The local edition refuses state-changing requests whose `Origin` is not localhost. |
| S-13 extension permissions | `cookies` remains: the session cookie is `SameSite=Lax`, so it cannot be sent on a cross-site fetch. The extension reads it only to exchange for a 2-hour token; no API call uses the web JWT. Host access stays per-origin. |
| S-15 email headers | CR/LF stripped from from/to/subject/reply-to. |
| S-17 password policy | bcrypt cost 12; passwords over 72 bytes rejected. |
| S-18 headers | HSTS omitted for the local edition; CSP now sets `default-src`, `script-src`, `style-src`, `img-src`, `connect-src`. |
| S-19 CI gates | CI runs tests, the billing self-test, the eval and an advisory report; Dependabot is configured. |
| S-20 consent | The web coach requires a consent checkbox before the mic opens; the extension remembers one before capture. |
| S-21 container user | The Docker runtime runs as the unprivileged `app` user. |

## Remaining

| Finding | Why it is still open | Plan |
|---|---|---|
| S-04 dependency advisories | The installed Next 14 line has no patched release for the reported advisories; npm proposes Next 16.5.1, which is a framework migration (async `cookies()`/`headers()`, async params, React 19). | Schedule the upgrade as its own change; the image optimiser endpoint is unused and should be blocked in middleware until then. `npm audit` runs in CI (report-only). |
| S-05 full sandbox | Parsing still runs in-process with limits. A determined zip bomb can still consume CPU. | Move parsing to a worker with a hard timeout, or a separate service. |
| S-10 MFA | Step-up uses the account password; there is no TOTP for admins. | Add TOTP or passkey for platform admins. |
| S-14 RLS | Tenant isolation is still application-level. | Add Postgres RLS or a repository layer with cross-tenant tests for every route. |
| S-16 retention job | Retention is documented; no purge job runs. | Add a scheduled purge and hash-chain the audit table. |

## Checks

```bash
npm test                 # includes CORS allow/deny and token-rule tests
npm run test:billing     # signed webhook payloads, 29 assertions
npm audit --omit=dev     # report; see S-04
```

Runtime checks worth doing after a deploy:

- Boot without `AUTH_SECRET` in production → process exits.
- Sign in, copy the cookie, change nothing: `Authorization: Bearer <cookie token>` → 401 (wrong audience).
- Sign out, then replay an extension token → 401 (session version bumped).
- Call the API from an unlisted extension → no `access-control-allow-origin`.
- Upload an injection document → the cue does not follow it.
- Loop 25 coaching turns → 429.
