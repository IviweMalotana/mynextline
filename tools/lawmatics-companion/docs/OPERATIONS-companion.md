# Laurel Companion: one-time setup, then no terminal

The companion is the local Playwright bridge that drives Lawmatics. It must run
on the machine that has the Lawmatics login. The admin page cannot start a local
process directly, so the first setup registers a tiny launcher and a Windows
protocol handler. After that, the companion starts at sign-in and the admin
**Launch companion** button starts it on demand.

If you would rather not use the admin portal for the Lawmatics actions, use the
command line in `docs/OPERATIONS-laurel-cli.md`. It talks to the same companion
and supports check contact, create matter, intake form fill, retainer, submit and
the full workflow.

## One time

1. Install Node 20+ (`node --version`).
2. Create `laurel-companion/.env` (copy `.env.example`):

   ```
   LAWMATICS_GOOGLE_SSO=true
   TEST_MODE=true
   LEAD_ATTORNEY=Josh White
   ```

   No Lawmatics password is stored for Google sign-in. The companion keeps the
   Google session in `.browser-profile/` (gitignored). It launches system Chrome
   when available, because Google refuses sign-in more often in Playwright's
   bundled Chromium; set `LAWMATICS_BROWSER_CHANNEL=bundled` to force the
   bundled one. `HEADLESS` is ignored while Google SSO is on, because a hidden
   window cannot complete a sign-in.

3. In PowerShell, from the repo:

   ```powershell
   cd laurel-companion
   powershell -ExecutionPolicy Bypass -File install-startup.ps1
   ```

The installer:

- runs `npm install` if needed;
- starts the companion now, hidden;
- adds a **Laurel Companion** shortcut to the Windows Startup folder;
- registers `laurel-companion://start` so the admin button can launch it.

You never run `npm start` again.

## Daily use

1. Sign in to Windows — the companion starts automatically.
2. In admin, open **Laurel → Clients** or **Call Copilot**.
3. Click **Open sign-in window** (it also connects the socket). Keep that window
   signed in to Lawmatics, and to Eve and Scorpion if you use them there.
4. Sign in with Google and the one-time verification code in that window once.
   Later runs reuse `.browser-profile` and skip the prompt until Google expires
   the session. Your own Lawmatics browser tab is not used.

**Open sign-in window** never runs a contact search; it only launches the
companion browser and lands on Lawmatics. **Check contact** is separate and
uses the top search bar. Closing the sign-in window is safe: the cookies are
already in `.browser-profile`, and the next action relaunches the window.

## What Check contact returns

It follows the firm's own lookup path and never writes anything:

1. Global search from the dashboard, then the contact record link
   (`/contacts/<id>`).
2. Contact page for the email and name.
3. Matters tab (`/contacts/<id>/matters`) for matter count and matter id.
4. Matter details (`/matters/<id>/details`) for the **Matter Information**
   fields: Stage, Status, Matter Owner (the CX/intake owner), Lead Attorney,
   Originating Attorney, Assigned Staff.
5. Activity log (`/matters/<id>/activities`) for **Created By**.

Empty attorney/staff values are returned as `null` and shown as
"Not assigned", so "no lawyer assigned" is distinguishable from a failed read.

## Create matter and intake form (verified flow)

The companion follows the path verified in the live tenant:

1. **Create Matter** on the contact, case title, then the react-selects
   `PRACTICE AREA`, `MATTER OWNER`, `LEAD ATTORNEY`, `PIPELINE/STAGE`, then
   **Save And Go To**. The matter id is read from the resulting URL.
2. **Open Form** → pick `Laurel Employment Law Intake Form v2` → **OPEN**. The
   form opens in a **new tab**, and the companion switches to that tab for all
   form actions.
3. **Fill** text fields with the native value setter and dropdowns through each
   react-select's `onChange` prop, in one pass. Dates use click, type,
   `Enter`.
4. **Save**: the form auto-saves on every change. The `Form Saved &
   Unsubmitted` badge is the confirmation; there is often no Save button, and
   the companion treats the badge as a successful save.
5. **Never submit** unless the operator clicks Send to lawyers. `SUBMIT` is a
   separate action.

Dropdown values must exist in Lawmatics. Known gaps: "Gender identity" (use
`Sex/Gender`), `Ivi Malotana` may be absent from Intake Specialist, and the
document-sent options are `45%` / `50%`.

## Check Lawmatics from the Call Copilot

**Check Lawmatics** is the one lookup button on the Copilot. Paste the caller's
number, add the name if they gave one, and press it. The companion:

1. searches by the number, then by the name when the number finds nothing;
2. creates the contact if neither finds a record;
3. reads the contact's matters and stops if one already exists;
4. otherwise creates the matter at stage **Intake Scheduled**.

It does not open the form; **Create matter & fill** still runs the full workflow
when the call is ready. The old `Pursuing` stage is no longer used, so a missing
stage option in the tenant should be reported rather than silently skipped.


## Conditional reveals

The form mounts child fields only after a parent answer commits. The companion
fills in waves:

1. Always-visible fields and every parent select.
2. Each parent's children, scoped to that parent and only after the child label
   is in the DOM (no fixed sleeps). This matters because a dozen reveals all use
   the label "Additional Information".
3. Dates, once conditional date fields exist.
4. A per-field fallback for anything still missing.

The map is `REVEAL_RULES` in `laurel-companion/lawmatics.mjs`: Still Employed →
dates and severance, Hourly vs Salary → rate vs annual salary, discrimination →
basis/date/harm, harassment → four children, medical visits → type/records,
work complaint → who/how/retaliation, and the rest of the live form's
conditional blocks.

Fields whose data never appears in the call form state cannot be invented; they
are left blank and reported in the sync count rather than filled with
placeholder text.

### Fixed form values

These are applied on every fill from `FORM_DEFAULTS` in
`laurel-companion/lawmatics.mjs`:

| Field | Value | Behaviour |
|---|---|---|
| Type of document sent | `45%` | Always overrides |
| Intake Specialist | `Nicole` | Always overrides |
| Tags for completion | `Intake Form Complete` | Only when the call did not set tags |

Dropdowns that load asynchronously (Tags, Owned By) are retried through the
click/type react-select picker after the bulk pass.

If the admin says “Cannot reach companion”, click **Launch companion** in the
dialog. If the browser blocks the custom protocol, run
`laurel-companion\start-companion.vbs` once.

## Troubleshooting

| Symptom | Check |
|---|---|
| Nothing happens on Launch companion | Run `install-startup.ps1` again; the protocol is per Windows user |
| Connect fails | Double-click `laurel-companion\start-companion.vbs`, then read `laurel-companion/companion.log` |
| Server exits immediately | `.env` is missing and `LAWMATICS_GOOGLE_SSO` is not `true` |
| Port 6483 in use | Another companion instance is already running; close the duplicate Node process |
| Google sign-in rejected | Use a normal Chrome profile window; the companion opens system Chrome. Complete any MFA, then leave the window open until it lands on the Lawmatics dashboard |
| Asks for the Google code again | Google expired the session. Enter the current code in the companion window; the profile keeps it for the next runs |
| Sign-in prompt every run | `.browser-profile/` is being deleted or the window is closed before sign-in finishes |
| Check contact reports no matter | Verify the number in Lawmatics; the check falls back to the Matters search |
| Check contact types into the left navigation | The companion picks the top bar search by position and skips sidebar/nav inputs. If the Lawmatics layout changes, set `LAWMATICS_SEARCH_SELECTOR` in `.env` to the top search `<input>` and restart |

## Security

- The Google session lives in `laurel-companion/.browser-profile/` (gitignored),
  never in the repo. Treat that folder like a password.
- The companion listens on `localhost:6483` only; it is not exposed to the
  internet.
- The `laurel-companion://` handler runs only `start-companion.vbs` for the
  current Windows user.

## Client journey and next step

Each client row shows a **Next step**: Not called yet, Confirm call result,
Offer / send retainer, Awaiting signature, Retainer signed, Follow up (track C),
or Sent to lawyers.

After a call, confirm **Answered**, **No answer** or **VM** in the row; that
result is stored on the latest call (`LaurelCalls.Outcome`) and drives the next
step. Retainer status comes from the matter; when Lawmatics shows the client has
signed, set the matter to signed (the automatic read-back is still to be wired).

## EOD drafting in Gmail

**Draft EOD in Gmail** asks the API for the day's stats and has the companion
open Gmail in its persistent browser, fill To, Subject and Body, and save the
draft. Nothing is sent: you review and press Send. The companion's Google
session must be signed in to the address that should send the email.

The direct **Send EOD email** button still exists for the API/Resend path.

## Zoom call ID

Paste the Zoom meeting ID into the box next to **Save Call** on the Copilot
page. It is saved on the call (`LaurelCalls.ZoomMeetingId`) and appended to the
intake form's **Additional notes from the intaker** as `Zoom call ID: ...`, so
it travels with the form instead of needing a custom field.

## End-of-day email

**Laurel, Clients, Send EOD via Gmail** gathers the day's summary and has the
companion send it from Gmail in its persistent browser: consultations, signs
completed, total clients called, and the signed clients. No Resend or SMTP
transport is involved.

**Draft EOD in Gmail** does the same but saves a draft instead of sending.
Recipients come from `Laurel__EodRecipients` (comma separated); the default is
`ivi@`, `kobe@`, `renee@` and `eli@laurelemploymentlaw.com`. The Gmail account
signed into the companion is the sender.

## Follow-up calendar

Each client row has **Follow-ups**. Pick track A (hot), B (warm) or C (cold),
the call date and best time, and the API creates the whole cadence plus the
"close file" event, with the scripts in each event description.

Google Calendar uses OAuth as Ivi, with the refresh token stored in env. Authorize
with **ivi@laurelemploymentlaw.com** and keep `CalendarId=primary`; events then
land on Ivi's own calendar.

```
GoogleCalendar__ClientId=...
GoogleCalendar__ClientSecret=...
GoogleCalendar__RefreshToken=...
GoogleCalendar__CalendarId=primary
GoogleCalendar__TimeZone=America/Los_Angeles
```

To get the refresh token once: Google Cloud console, OAuth client (Desktop or
Web), enable the Calendar API, then run the OAuth consent with scope
`https://www.googleapis.com/auth/calendar.events` and `access_type=offline`.
Exchange the code at `https://oauth2.googleapis.com/token` and copy
`refresh_token`. Without these values the Follow-ups button reports that
Calendar is not connected; nothing else breaks.
