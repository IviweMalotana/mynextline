# Archived: Lawmatics companion

This folder is the old **Lawmatics intake companion**, moved here when the Laurel
call copilot was removed from the BDP admin panel in November 2026. It is kept
for reference only.

It is **not** part of Sales Assist, is not built or deployed, and is excluded
from the Docker and Vercel uploads.

Why it is archived rather than runnable: the CLI and the companion talked to the
`/api/laurel/*` endpoints and the Laurel coaching/extraction services that were
deleted from `BDP.API`. Those routes no longer exist, so the tool cannot create
matters, fill the intake form, send a retainer or triage calls. The browser
automation in `lawmatics.mjs` still shows how the Lawmatics flow was driven, and
the coach material still documents the sales method.

If this workflow is needed again, rebuild it as its own app with its own API
rather than restoring it into the admin panel.
