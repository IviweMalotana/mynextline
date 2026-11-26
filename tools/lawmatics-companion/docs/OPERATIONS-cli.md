# Laurel command line

Run the Lawmatics side of Laurel from a terminal, without the admin portal. The CLI talks to the local companion over WebSocket. The companion still needs the Lawmatics browser session, because Lawmatics has no API for this workflow.

## Once per machine

```powershell
cd laurel-companion
npm install
node cli.mjs start
node cli.mjs signin
```

`start` launches the companion in the background and writes to `companion.log`. `signin` opens the persistent Lawmatics window. Sign in to Lawmatics, Eve and Scorpion once. Later runs reuse `.browser-profile`.

From the same folder you can use `laurel.cmd` instead of `node cli.mjs`:

```powershell
.\laurel.cmd status
```

To run it from anywhere, add `laurel-companion` to `PATH`, or run `npm link` once.

## While you are on a call

Drop fields as the client gives them. Each call is a small file under `sessions/`, keyed by phone.

```powershell
node cli.mjs drop --phone 0723473936 --name "Thandi Mokoena"
node cli.mjs drop --phone 0723473936 --email thandi@example.com
node cli.mjs drop --phone 0723473936 --company "Acme (Pty) Ltd" --case "Unfair dismissal"
node cli.mjs drop --phone 0723473936 --notes "Let go on 31 October, no severance"
node cli.mjs drop --phone 0723473936 --zoom 812 3456 7890 --check
node cli.mjs show --phone 0723473936
```

`--check` also searches Lawmatics for the phone and prints whether the contact and matter exist.

When enough is captured, one command runs the whole Lawmatics path:

```powershell
node cli.mjs start-case --phone 0723473936
```

It checks the contact, creates the contact if missing, creates the matter if the contact has none, opens the intake form, applies the standard values and syncs every field that has been dropped. It stops with the form open. If a matter already exists it stops and tells you; add `--new-matter` to create another.

The matter defaults are the ones in `lawmatics.mjs`: Plaintiff Employment Law, matter owner Ivi Malotana, lead attorney Josh White, stage Intake Scheduled. The form defaults are document sent 45% and intake specialist Nicole. Both are applied by the companion, not by the CLI.

## After the call

```powershell
node cli.mjs update --phone 0723473936
```

It checks Lawmatics again, creates anything missing, and reports a name mismatch between the call notes and the Lawmatics contact. It does not overwrite a contact name yet.

Scorpion and Zoom are not automated. The companion keeps the browser session signed in to them, but there are no selectors for updating a contact or a status. Send the URLs and the exact fields, or add a small adapter in `lawmatics.mjs`, and the same `update` command can drive them.

## Case triage from messy notes or a transcript

```powershell
node cli.mjs assess --file transcript.txt
node cli.mjs assess --file CallTranscript.vtt
node cli.mjs assess --phone 0723473936
node cli.mjs assess --notes "Fired after complaining about unpaid overtime, last week" --form form.json
node cli.mjs assess --file CallTranscript.vtt --dry-run
```

`.vtt` recordings (Zoom, Meet, Teams) work directly: speaker labels and cue times are read from the file, so a phone number as the speaker name is kept as the client. `--dry-run` prints the parsed lines and stops before calling the API, which is the quickest way to check a transcript was read correctly.

A long call keeps the opening and the end of the transcript, with the middle marked as omitted, because the story is at the start and the timeline at the end.

It returns one of three decisions:

- `TAKE`
- `DO NOT TAKE`
- `NEEDS MORE INFO`

The output follows the firm's case assessment dashboard. It opens with PAGA (GREEN, YELLOW or RED), the mediation recommendation and score out of 10, and an A–D case rating with one line of reasoning. Then it gives the case summary, the four qualifying gates (3 months, $70,000 or $33/hour, 100 employees, FEHA protected class), the timeline, a plain-language narrative, causes of action ordered weakest to strongest, the PAGA working, the mediation factors and data gaps, and exactly 15 next questions for the prospective client. It closes with a four-sentence attorney assignment summary. If the employer is Walmart or Target it flags Eric Suits before assignment. It also returns reasons, any legal stoppers, missing facts, the next question and a deadline note, and uses the playbook files as the source of truth. It never creates a matter and never sends anything.

In the admin portal, open **Call History**, open a call and use the **Assessment** tab, then **Run case assessment**. It shows the same dashboard and sections for the saved transcript.

Add the API credentials to `laurel-companion/.env` once:

```
LAUREL_API_URL=https://api.bedifferentpackaging.com
LAUREL_API_EMAIL=your-admin-login
LAUREL_API_PASSWORD=your-admin-password
```

Or use `LAUREL_API_TOKEN` from an existing login. The CLI uses the same API and the same DeepSeek model as the admin portal. Do not commit `.env`.

When a test transcript gets the wrong decision, the fix belongs in `BDP.API/Laurel/playbook/`, not in the CLI. Add the rule or the stopper that was missing, then rerun the transcript.

## End of day report

One command reads the day's downloaded recordings and writes the report email the team sends at close.

```powershell
node cli.mjs eod
node cli.mjs eod --date 2026-11-06
node cli.mjs eod --dir "C:\Users\User\Downloads" --out eod.txt
```

It takes every `.vtt` in the folder, groups them by the date in the recording name, and uses the most recent date unless `--date` says otherwise. Duplicate downloads (`... (1).vtt`) are ignored. The email is printed to the terminal and saved with `--out`.

The counts and the lists come from the same pass, so they cannot disagree. Each call lands in one bucket: signatures, consultations, existing clients, routed, declined, callbacks. A retainer that was sent but not signed counts as a consultation, not a signature.

In the admin portal, open **Call History** and use **End of day report**: pick the date, generate, then copy the email. That path reads the calls saved in the database rather than the Downloads folder.

If a call is sorted into the wrong bucket, the fix belongs in the prompt in `BDP.API/Services/LaurelEodService.cs`, not in the formatter.

## Keep the recordings after Downloads is emptied

The Downloads folder is temporary. Import it once so the report, the call history and coaching keep working after the files are gone.

```powershell
node cli.mjs import
node cli.mjs import --dir "C:\Users\User\Downloads"
```

It posts every `.vtt`, ignores duplicate downloads (`... (1).vtt`), and skips a call that is already stored. A call is identified by its Zoom meeting id, or by start time and line count when the name has no meeting id. Imported calls appear in **Call History** like any other call and are used by the admin end-of-day report.

## Learn from every transcript

Importing keeps the transcripts. Learning turns them into coaching.

```powershell
node cli.mjs learn
node cli.mjs learn --out ..\BDP.API\Laurel\playbook\05-call-patterns.md
```

It reads every downloaded transcript, extracts repeatable patterns about how the call is run, anonymises names, numbers, employers and emails, and returns a markdown section for the playbook. Save it as `BDP.API/Laurel/playbook/05-call-patterns.md` and the coaching engine and triage load it automatically, because every `.md` file in that folder is read in filename order.

The output is a draft. Read it before committing: it must not name a caller or invent a rule. The playbook is capped at 140k characters, so keep the section tight.

## Attach a transcript to a saved call

Calls are not transcribed live. Upload the recording transcript to the saved call and the intake fields are extracted and captured on it.

In the admin portal, open the call, go to **Transcript** and use **Upload transcript**. It accepts Zoom, Meet and Teams `.vtt` files and plain text. The transcript replaces the call's lines, the start time is read from a `GMT` file name when present, and the intake fields are extracted into the call.

From the CLI:

```powershell
node cli.mjs attach --call 42 --file CallTranscript.vtt
node cli.mjs assess --call 42
```

`assess --call` runs the full dashboard on the saved transcript and stores the rating and assessment on the call.

## Call stages

Every call has five stages:

1. Transcript captured
2. Scorpion updated with the name, status and lead source
3. Retainer sent in Lawmatics
4. Retainer signed
5. Lawmatics updated with the Zoom caller ID, the Scorpion lead source, the Eve assessment under the severance field and the AI score

In the admin, open the call and use the **Stages** tab. It shows the checklist and one button for the next stage. The retainer send and signature are done by hand in Lawmatics, then recorded here. The Lawmatics step builds the exact block to paste.

From the CLI:

```powershell
node cli.mjs stages --call 42
node cli.mjs record --call 42 --scorpion --source "Google"
node cli.mjs record --call 42 --retainer-sent
node cli.mjs record --call 42 --retainer-signed
node cli.mjs record --call 42 --lawmatics --zoom "caller id" --source "Google"
```

Scorpion still has no selectors or API wired, so the admin opens Scorpion and the operator records the update. Supply the URL and field names and the companion can drive it the same way it drives Lawmatics.

## Commands

```text
node cli.mjs status
node cli.mjs check --phone 0723473936
node cli.mjs contact --first Thandi --last Mokoena --email thandi@example.com --phone 0723473936 --company "Acme (Pty) Ltd"
node cli.mjs matter --title "Thandi Mokoena" --contact "Thandi Mokoena"
node cli.mjs form
node cli.mjs fill --file form.json
node cli.mjs sync --file form.json
node cli.mjs retainer --yes
node cli.mjs save
node cli.mjs submit --yes
node cli.mjs send-lawyers --yes --transcript-file transcript.txt
node cli.mjs workflow --file form.json --phone 0723473936
node cli.mjs company --name "Acme (Pty) Ltd"
node cli.mjs email --to client@example.com --subject "Your intake form" --body-file body.txt
node cli.mjs email --to client@example.com --subject "Your intake form" --body-file body.txt --send --yes
node cli.mjs close
```

Use `--json` on any command to print the raw companion response. Use `--timeout 300000` for a slow form fill.

## The form file

`fill`, `sync` and `workflow` take the same key/value state the admin form uses. The keys are defined in `FIELD_TO_LABEL` in `lawmatics.mjs`. A minimal example:

```json
{
  "firstName": "Thandi",
  "lastName": "Mokoena",
  "phone": "072 347 3936",
  "email": "thandi@example.com",
  "employerName": "Acme (Pty) Ltd",
  "jobTitle": "Operations Manager",
  "stillEmployed": "No",
  "lastDayWorked": "2026-10-31",
  "hourlyOrSalary": "Salary",
  "discriminated": "No",
  "harassed": "No",
  "retaliated": "No"
}
```

The companion fills the fields in waves because the form reveals child fields after a parent answer. Do not add keys that are not in `FIELD_TO_LABEL`; they are ignored.

## The full workflow

`workflow` does what the admin button does:

1. Search for the phone number.
2. Create the contact if it is missing.
3. Create the matter.
4. Open the Laurel Employment Law Intake Form v2.
5. Pre-fill the standard values.
6. Sync the form state.

It stops with the form open. Submit and send are separate, deliberate commands.

## Safety

`retainer`, `submit`, `send-lawyers` and `email --send` require `--yes`. There is no undo, and submitting a form or sending a retainer is a client-facing action. Everything else is read or draft.

## What still needs the browser

The CLI is the interface. Lawmatics still runs in the companion's Chrome window. Google sign-in expires occasionally; when it does, run `node cli.mjs signin` and sign in again.

## Troubleshooting

| Symptom | What to do |
|---|---|
| `Companion not reachable` | `node cli.mjs start`, then `node cli.mjs status` |
| `connected: not logged in yet` | `node cli.mjs signin`, sign in, then retry |
| `No matter open` | Run `node cli.mjs matter` or `workflow` first |
| `Intake form not open` | Run `node cli.mjs form` |
| Form fill is slow | Add `--timeout 300000` |
| A field is skipped | Check the key against `FIELD_TO_LABEL`; the value may not exist in the Lawmatics dropdown |

The companion log is `laurel-companion/companion.log`.

## Next step

Audio import is not in the CLI yet. The chosen path is: point the CLI at a recording, transcribe it with Deepgram, run coaching, extraction and summary through the BDP API, then feed the extracted fields into `workflow`. That comes after the Lawmatics commands.
