#!/usr/bin/env node
/**
 * Laurel command line.
 *
 * Drives the local Lawmatics companion without opening the admin portal. The
 * companion must be running on this machine, because it holds the Lawmatics
 * browser session. Start it with `node cli.mjs start`.
 *
 * Safety: anything that sends a document to a client or the lawyers requires
 * --yes. Reading, checking, creating a matter and filling a form do not.
 */

import { readFileSync, existsSync, openSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, basename } from "node:path";
import net from "node:net";
import WebSocket from "ws";

const HERE = dirname(fileURLToPath(import.meta.url));

// Load laurel-companion/.env so the CLI can use the same API credentials as the
// companion without exporting them in every terminal.
function loadEnv() {
  const envPath = join(HERE, ".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

const PORT = Number(process.env.LAUREL_COMPANION_PORT || 6483);
const WS_URL = `ws://127.0.0.1:${PORT}`;
const SESSION_DIR = join(HERE, "sessions");

function phoneKey(value) {
  return String(value || "").replace(/\D/g, "");
}

function sessionPath(phone) {
  return join(SESSION_DIR, `${phoneKey(phone)}.json`);
}

function loadSession(phone) {
  const path = sessionPath(phone);
  if (!existsSync(path)) return { phone };
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { phone };
  }
}

function saveSession(phone, state) {
  mkdirSync(SESSION_DIR, { recursive: true });
  const path = sessionPath(phone);
  writeFileSync(path, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
  return path;
}

function splitName(name) {
  const parts = String(name || "").trim().split(/\s+/);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function mergeDrop(phone, args) {
  const state = loadSession(phone);
  if (args.name) state.name = value(args.name);
  if (args.email) state.email = value(args.email);
  if (args.company) state.company = value(args.company);
  if (args.case) state.caseTitle = value(args.case);
  if (args.notes) state.additionalNotes = [state.additionalNotes, value(args.notes)].filter(Boolean).join("\n");
  if (args.zoom) state.zoomMeetingId = value(args.zoom);
  if (args.title) state.caseTitle = value(args.title);
  if (args["first-name"]) state.firstName = value(args["first-name"]);
  if (args["last-name"]) state.lastName = value(args["last-name"]);
  if (args.field) {
    const [key, ...rest] = String(value(args.field)).split("=");
    if (key && rest.length) state[key.trim()] = rest.join("=").trim();
  }
  state.phone = value(phone);
  return state;
}

const RESULT_TYPES = {
  ping: "pong",
  get_status: "status",
  login: "status",
  open_signin: "status",
  open_browser: "status",
  close: "status",
  search_contact: "search_result",
  check_contact: "contact_check_result",
  create_contact: "contact_result",
  create_matter: "matter_result",
  open_intake_form: "form_result",
  fill_fields: "field_results",
  prefill_standards: "field_results",
  sync_all: "field_results",
  save_form: "save_result",
  submit_form: "submit_result",
  send_retainer: "retainer_result",
  send_to_lawyers: "send_to_lawyers_result",
  full_workflow: "field_results",
  company_lookup: "company_lookup_result",
  draft_email: "draft_result",
  send_email: "draft_result",
};

function usage() {
  console.log(`Laurel command line

  node cli.mjs start                 start the companion in the background
  node cli.mjs status                show the companion and Lawmatics state
  node cli.mjs signin                open the Lawmatics sign-in window
  node cli.mjs login                 launch the browser and wait for login
  node cli.mjs check --phone 072...  find a contact and their matter
  node cli.mjs drop --phone 072... --name "Thandi Mokoena" --email ... [--case ...] [--notes ...]
  node cli.mjs show --phone 072...   show what has been dropped for this call
  node cli.mjs start-case --phone 072... [--new-matter]
                                     check contact, create if missing, create matter, open and fill the form
  node cli.mjs update --phone 072... check Lawmatics after the call and create anything missing
  node cli.mjs assess --file transcript.txt|.vtt [--notes ...] [--phone ...] [--dry-run]
                                     take / do not take, causes, PAGA, mediation, A-D rating
  node cli.mjs assess --call 42      assess a saved call and record the score on it
  node cli.mjs attach --call 42 --file CallTranscript.vtt
                                     upload a transcript to a saved call and extract fields
  node cli.mjs stages --call 42      show the per-call stage checklist and next action
  node cli.mjs record --call 42 --scorpion --source "Google"
                                     record Scorpion / retainer / Lawmatics stages
  node cli.mjs eod [--dir C:\Users\You\Downloads] [--date yyyy-MM-dd] [--out eod.txt]
                                     end-of-day email written from the day's transcripts
  node cli.mjs import [--dir C:\Users\You\Downloads]
                                     save every downloaded transcript in the database
  node cli.mjs learn [--dir C:\Users\You\Downloads] [--out patterns.md]
                                     anonymised coaching patterns from every transcript
  node cli.mjs search --phone ...    find a contact only
  node cli.mjs contact --first .. --last .. --email .. --phone ..
  node cli.mjs matter --title .. --contact "First Last"
  node cli.mjs form                  open the Laurel intake form
  node cli.mjs fill --file form.json [--standards]
  node cli.mjs sync --file form.json
  node cli.mjs retainer --yes [--attorney "Josh White"] [--template "..."]
  node cli.mjs save                  save the open form
  node cli.mjs submit --yes          submit the form to the lawyers
  node cli.mjs send-lawyers --yes --transcript-file transcript.txt
  node cli.mjs workflow --file form.json --phone 072... --first .. --last ..
  node cli.mjs company --name "..."
  node cli.mjs email --to .. --subject .. --body "text" [--send --yes]
  node cli.mjs email --to .. --subject .. --body-file body.txt [--send --yes]
  node cli.mjs close                 close the companion browser

Options:
  --json            print the raw companion response
  --timeout 300000  wait longer for a slow form fill
  --port 6483       companion port, or set LAUREL_COMPANION_PORT

The form file is the same key/value state the admin uses, for example:
  {
    "firstName": "Thandi",
    "lastName": "Mokoena",
    "phone": "072 000 0000",
    "email": "thandi@example.com",
    "employerName": "Acme (Pty) Ltd",
    "stillEmployed": "No",
    "lastDayWorked": "2026-10-31"
  }

Submit, retainer, send-lawyers and a sent email need --yes. There is no undo.`);
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      out._.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    if (eq > -1) {
      out[token.slice(2, eq)] = token.slice(eq + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    setTimeout(() => done(false), 800);
  });
}

async function start() {
  if (await portOpen(PORT)) {
    console.log(`Companion already listening on ${PORT}`);
    return;
  }
  const logPath = join(HERE, "companion.log");
  const log = openSync(logPath, "a");
  const child = spawn(process.execPath, [join(HERE, "server.mjs")], {
    cwd: HERE,
    detached: true,
    stdio: ["ignore", log, log],
    windowsHide: true,
  });
  child.unref();

  for (let i = 0; i < 40; i += 1) {
    if (await portOpen(PORT)) {
      console.log(`Companion started on ${PORT}. Log: ${logPath}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Companion did not start. Read ${logPath}`);
}

function connect() {
  return new Promise((resolve, reject) => {
    if (!existsSync(join(HERE, "server.mjs"))) {
      reject(new Error("Run this from the laurel-companion folder."));
      return;
    }
    const ws = new WebSocket(WS_URL);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Companion not reachable on ${WS_URL}. Run: node cli.mjs start`));
    }, 4000);
    ws.once("open", () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.once("error", () => {
      clearTimeout(timer);
      reject(new Error(`Companion not reachable on ${WS_URL}. Run: node cli.mjs start`));
    });
  });
}

function sendAndWait(ws, type, payload, expected, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s waiting for ${expected}`));
    }, timeoutMs);

    function onMessage(raw) {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === "error") {
        cleanup();
        reject(new Error(msg.message || "Companion error"));
        return;
      }
      if (msg.type === expected || (expected === "status" && msg.type === "status")) {
        cleanup();
        resolve(msg);
      }
    }
    function onClose() {
      cleanup();
      reject(new Error("Companion connection closed"));
    }
    function cleanup() {
      clearTimeout(timer);
      ws.off("message", onMessage);
      ws.off("close", onClose);
    }

    ws.on("message", onMessage);
    ws.once("close", onClose);
    ws.send(JSON.stringify({ type, ...payload }));
  });
}

function requireYes(args, what) {
  if (!args.yes) {
    throw new Error(`${what} sends something. Add --yes if that is intended.`);
  }
}

function readForm(args) {
  if (!args.file) throw new Error("Add --file form.json");
  const raw = JSON.parse(readFileSync(args.file, "utf8"));
  return raw && raw.formState ? raw.formState : raw;
}

function value(v) {
  return v === true ? "" : String(v);
}

function summary(type, msg) {
  switch (type) {
    case "status":
      console.log(`${msg.status || "status"}${msg.message ? ": " + msg.message : ""}`);
      if (msg.matterOpen) console.log("matter open");
      if (msg.formOpen) console.log("intake form open");
      return;
    case "contact_check_result":
      console.log(msg.found ? `found: ${msg.contactName || msg.name || "contact"}` : "not found");
      if (msg.hasMatter !== undefined) console.log(`matter: ${msg.hasMatter ? "yes" : "no"}`);
      for (const [key, val] of Object.entries(msg)) {
        if (["type", "found", "contactName", "name", "hasMatter", "message"].includes(key)) continue;
        if (val === null || val === undefined || val === "") continue;
        console.log(`${key}: ${typeof val === "object" ? JSON.stringify(val) : val}`);
      }
      return;
    case "field_results": {
      const results = msg.results || [];
      const filled = results.filter((r) => r.filled !== false);
      console.log(`${filled.length}/${results.length || "?"} fields handled`);
      for (const r of results) {
        console.log(`${r.filled === false ? "skip" : "ok  "} ${r.label || r.field || ""}${r.reason ? " — " + r.reason : ""}`);
      }
      if (msg.syncedFields) console.log(`synced total: ${msg.syncedFields.length}`);
      return;
    }
    case "matter_result":
      console.log(msg.created ? `matter created: ${msg.caseTitle}` : "matter not created");
      return;
    case "retainer_result":
      console.log(msg.sent ? `retainer sent: ${msg.template} | ${msg.attorney}` : `not sent: ${msg.message}`);
      return;
    case "submit_result":
      console.log(msg.submitted ? "form submitted" : `not submitted: ${msg.message}`);
      return;
    case "send_to_lawyers_result":
      console.log(msg.sent ? "sent to lawyers" : `not sent: ${msg.message}`);
      return;
    case "save_result":
      console.log(msg.saved ? "form saved" : `not saved: ${msg.message}`);
      return;
    case "draft_result":
      console.log(msg.sent ? "email sent" : msg.drafted ? "email drafted" : msg.message || "email not sent");
      return;
    case "company_lookup_result":
      console.log(JSON.stringify(msg, null, 2));
      return;
    default:
      console.log(JSON.stringify(msg, null, 2));
  }
}

/**
 * The common path: check the phone, create the contact if missing, create the
 * matter if the contact has none, then open and fill the intake form. Stops
 * with the form open. It never submits.
 */
async function runStartCase(ws, state, args, timeoutMs, log = console.log) {  const phone = value(state.phone || args.phone || "");
  if (!phone) throw new Error("Add --phone so the contact can be checked.");

  const name =
    state.name ||
    [state.firstName, state.lastName].filter(Boolean).join(" ") ||
    value(args.name || "");
  const parts = splitName(name);

  log(`checking Lawmatics for ${phone}`);
  const check = await sendAndWait(ws, "check_contact", { phone }, "contact_check_result", timeoutMs);
  log(check.found ? `contact: ${check.contactName || name}` : "contact: not found");

  let contactName = check.contactName || name;

  if (!check.found) {
    if (!parts.firstName && !parts.lastName) {
      throw new Error("The contact does not exist. Add --name so it can be created.");
    }
    const created = await sendAndWait(
      ws,
      "create_contact",
      {
        firstName: state.firstName || parts.firstName,
        lastName: state.lastName || parts.lastName,
        company: state.company || state.employerName || "",
        email: state.email || "",
        phone,
      },
      "contact_result",
      timeoutMs,
    );
    log(created.message || "contact created");
    contactName = [state.firstName || parts.firstName, state.lastName || parts.lastName].filter(Boolean).join(" ");
  }

  if (check.hasMatter && !args["new-matter"]) {
    log(`matter already exists${check.matterId ? `: ${check.matterId}` : ""}. Use --new-matter to create another.`);
    return { check, matterCreated: false };
  }

  const title = state.caseTitle || value(args.title || "") || contactName || name;
  if (!title) throw new Error("A matter title is required. Add --title or --name.");

  log(`creating matter: ${title}`);
  const matter = await sendAndWait(
    ws,
    "create_matter",
    {
      caseTitle: title,
      associatedContact: contactName,
      testMode: args.test === undefined ? undefined : args.test === "true" || args.test === true,
    },
    "matter_result",
    timeoutMs,
  );
  log(matter.message || "matter created");

  log("opening intake form");
  await sendAndWait(ws, "open_intake_form", {}, "form_result", timeoutMs);
  log("pre-filling standard values");
  await sendAndWait(ws, "prefill_standards", {}, "field_results", timeoutMs);

  const notes = [
    state.additionalNotes,
    state.notes,
    state.zoomMeetingId ? `Zoom call ID: ${state.zoomMeetingId}` : null,
    state.caseTitle ? `Case: ${state.caseTitle}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const formState = {
    ...state,
    firstName: state.firstName || parts.firstName,
    lastName: state.lastName || parts.lastName,
    employerName: state.employerName || state.company || "",
    additionalNotes: notes,
  };

  log("syncing the form");
  const fields = await sendAndWait(ws, "sync_all", { formState }, "field_results", timeoutMs);
  summary("field_results", fields);
  log("form is open. Review it, then run retainer or submit with --yes.");
  return { check, matterCreated: true, fields };
}

function parseTranscript(text) {
  const raw = String(text).replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).map((line) => line.trim());
  const isVtt = /^WEBVTT/i.test(raw.trimStart());
  const out = [];
  let cueTime = 0;

  for (const line of lines) {
    if (!line) continue;

    if (isVtt) {
      if (/^WEBVTT/i.test(line)) continue;
      if (/^(NOTE|STYLE|REGION)\b/i.test(line)) continue;
      if (/^\d+$/.test(line)) continue;
      const cue = line.match(/^(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s+-->/);
      if (cue) {
        cueTime =
          Number(cue[1]) * 3600 + Number(cue[2]) * 60 + Number(cue[3]) + Number(cue[4]) / 1000;
        continue;
      }
    }

    const match = line.match(/^\[?([A-Za-z0-9+][A-Za-z0-9 .'+\-()]{0,39})\]?\s*:\s*(.+)$/);
    if (match) {
      out.push({
        speaker: match[1].trim(),
        text: match[2].trim(),
        timestamp: isVtt ? cueTime : out.length,
      });
      continue;
    }

    // A VTT cue wraps across lines; the second line is the same speaker.
    if (isVtt && out.length > 0) {
      out[out.length - 1].text += ` ${line}`;
      continue;
    }

    out.push({ speaker: "Unknown", text: line, timestamp: out.length });
  }

  return out;
}

async function apiToken(api) {
  if (process.env.LAUREL_API_TOKEN) return process.env.LAUREL_API_TOKEN;
  const email = process.env.LAUREL_API_EMAIL;
  const password = process.env.LAUREL_API_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Set LAUREL_API_TOKEN, or LAUREL_API_EMAIL and LAUREL_API_PASSWORD, in laurel-companion/.env",
    );
  }
  const res = await fetch(`${api}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.token) {
    throw new Error(data?.message || `API login failed (${res.status})`);
  }
  return data.token;
}

function printAssessment(result) {
  const yesNo = (v) => (v === true ? "Yes" : v === false ? "No" : "Unknown");

  console.log("=== CASE ASSESSMENT DASHBOARD ===");
  const paga = result.paga;
  if (paga) console.log(`PAGA          ${paga.color}${paga.rationale ? ` — ${paga.rationale}` : ""}`);
  const med = result.mediation;
  if (med) console.log(`MEDIATION     ${med.recommendation} — Score ${med.score}/10`);
  console.log(
    `CASE RATING   ${result.rating || "C"}${result.ratingReason ? ` — ${result.ratingReason}` : ""}`,
  );
  if (result.overallStrength) {
    console.log(
      `STRENGTH      ${result.overallStrength}${result.overallStrengthReason ? ` — ${result.overallStrengthReason}` : ""}`,
    );
  }
  if (result.walmartOrTarget) {
    console.log("FLAG          Walmart or Target — tell Eric Suits before assigning.");
  }

  const label =
    result.decision === "take"
      ? "TAKE"
      : result.decision === "refer"
        ? "REFER"
        : result.decision === "eliminate" || result.decision === "do_not_take"
          ? "DO NOT TAKE"
          : "NEEDS MORE INFO";
  console.log("");
  console.log(label + (result.confidence ? ` (${result.confidence} confidence)` : ""));
  if (typeof result.score === "number") console.log(`score: ${result.score}/100`);
  if (result.referral?.name || result.referral?.phone) {
    console.log(
      `refer to: ${result.referral.name || "referral"}${result.referral.phone ? ` (${result.referral.phone})` : ""}`,
    );
  }
  if (result.headline) console.log(result.headline);
  if (result.caseType) console.log(`case type: ${result.caseType}`);
  if (result.deadlineNote) console.log(`deadline: ${result.deadlineNote}`);

  if (result.summary) {
    console.log("\nCASE SUMMARY");
    console.log(result.summary);
  }

  if (result.gates) {
    console.log("\nQUALIFYING GATES");
    console.log(`1. Employed 3 months or longer: ${yesNo(result.gates.threeMonths)}`);
    console.log(`2. $70,000/year or $33.00/hour or more: ${yesNo(result.gates.salaryThreshold)}`);
    console.log(`3. Employer has 100 employees or more: ${yesNo(result.gates.hundredEmployees)}`);
    console.log(`4. FEHA protected class plus adverse action: ${yesNo(result.gates.fehaProtected)}`);
  }

  if (result.timeline?.length) {
    console.log("\nPART 1 — TIMELINE");
    for (const item of result.timeline) console.log(`- ${item}`);
  }
  if (result.narrative) {
    console.log("\nPLAIN-LANGUAGE SUMMARY");
    console.log(result.narrative);
  }

  if (result.causes?.length) {
    console.log("\nPART 2 — CAUSES OF ACTION (weakest to strongest)");
    for (const cause of result.causes) {
      console.log(`- ${cause.name} [${cause.strength}]${cause.evidence ? `: ${cause.evidence}` : ""}`);
      for (const question of cause.questions || []) console.log(`    ? ${question}`);
    }
  }

  if (paga) {
    console.log("\nPART 3/4 — PAGA");
    console.log(`Color: ${paga.color}`);
    if (paga.employeeCount) console.log(`Employees: ${paga.employeeCount}`);
    console.log(`20-2,000 California employees: ${yesNo(paga.californiaRange)}`);
    if (paga.locations) console.log(`Locations: ${paga.locations}`);
    console.log(`Systemic or individual: ${paga.systemic}`);
    if (paga.rationale) console.log(paga.rationale);
  }

  if (med) {
    console.log("\nPART 5 — MEDIATION");
    console.log(`Score: ${med.score}/10 — ${med.recommendation}`);
    const section = (title, items) => {
      if (!items || items.length === 0) return;
      console.log(`${title}:`);
      for (const item of items) console.log(`- ${item}`);
    };
    section("For", med.for);
    section("Against", med.against);
    section("Data gaps", med.dataGaps);
    if (med.rationale) console.log(med.rationale);
  }

  const section = (title, items) => {
    if (!items || items.length === 0) return;
    console.log(`\n${title}`);
    for (const item of items) console.log(`- ${item}`);
  };
  section("reasons", result.reasons);
  section("stoppers", result.stoppers);
  section("missing", result.missing);
  if (result.nextQuestion) console.log(`\nnext question: ${result.nextQuestion}`);

  if (result.followUpQuestions?.length) {
    console.log("\nNEXT 15 QUESTIONS FOR THE PROSPECTIVE CLIENT");
    result.followUpQuestions.forEach((q, i) => console.log(`${i + 1}. ${q}`));
  }

  if (result.attorneySummary) {
    console.log("\nATTORNEY ASSIGNMENT SUMMARY");
    console.log(result.attorneySummary);
  }
}

async function assessCase(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const token = await apiToken(api);
  let notes = args.notes ? value(args.notes) : "";
  let transcriptLines = [];
  let formState = {};
  const callId = args.call ? Number(value(args.call)) : null;

  if (callId) {
    const res = await fetch(`${api}/api/laurel/calls/${callId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const call = await res.json().catch(() => null);
    if (!res.ok || !call) throw new Error(call?.error || `Call ${callId} not found.`);
    transcriptLines = call.transcriptLines || [];
    formState = call.intakeState || {};
    notes = [notes, call.summary?.overview].filter(Boolean).join("\n");
  }

  if (args.file) {
    const text = readFileSync(value(args.file), "utf8");
    transcriptLines = parseTranscript(text);
  }
  if (args.form) {
    formState = JSON.parse(readFileSync(value(args.form), "utf8"));
  }
  if (args.phone) {
    const session = loadSession(args.phone);
    notes = [notes, session.additionalNotes, session.notes].filter(Boolean).join("\n");
    formState = { ...session, ...formState };
  }
  if (!notes && transcriptLines.length === 0) {
    throw new Error("Add --call id, --file transcript.txt or --notes with the call details.");
  }

  if (args["dry-run"]) {
    console.log(`${transcriptLines.length} transcript lines`);
    for (const line of transcriptLines.slice(0, 12)) {
      console.log(`[${line.timestamp}] ${line.speaker}: ${line.text}`);
    }
    if (transcriptLines.length > 12) console.log(`... ${transcriptLines.length - 12} more`);
    return;
  }

  const res = await fetch(`${api}/api/laurel/assess`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ notes, transcriptLines, formState }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Assessment failed (${res.status})`);
  }
  // The server reports an AI or playbook failure as an error flag rather than a
  // decision, so a broken call never reads as "needs more info".
  if (data?.isError) {
    throw new Error(data.headline || data.summary || "Assessment failed.");
  }

  if (callId) {
    await fetch(`${api}/api/laurel/calls/${callId}/workflow`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "assessment",
        aiRating: data.rating,
        aiScore: data.overallStrength,
        aiSummary: data.attorneySummary || data.summary,
        assessmentText: assessmentToText(data),
      }),
    });
  }

  if (args.json) {
    console.log(JSON.stringify(data, null, 2));
  } else {
    printAssessment(data);
  }
}

function assessmentToText(data) {
  const lines = ["CASE ASSESSMENT"];
  if (data.paga) lines.push(`PAGA: ${data.paga.color} - ${data.paga.rationale}`);
  if (data.mediation) lines.push(`MEDIATION: ${data.mediation.recommendation} - Score ${data.mediation.score}/10`);
  lines.push(`CASE RATING: ${data.rating} - ${data.ratingReason}`);
  if (data.overallStrength) lines.push(`OVERALL STRENGTH: ${data.overallStrength} - ${data.overallStrengthReason}`);
  if (data.summary) lines.push("", `SUMMARY: ${data.summary}`);
  if (data.causes?.length) {
    lines.push("", "CAUSES OF ACTION:");
    for (const cause of data.causes) {
      lines.push(`- ${cause.name} [${cause.strength}]${cause.evidence ? `: ${cause.evidence}` : ""}`);
    }
  }
  if (data.attorneySummary) lines.push("", `ATTORNEY ASSIGNMENT SUMMARY: ${data.attorneySummary}`);
  if (data.followUpQuestions?.length) {
    lines.push("", "NEXT QUESTIONS:");
    data.followUpQuestions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
  }
  return lines.join("\n");
}

async function eodReport(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const dir = args.dir
    ? value(args.dir)
    : join(process.env.USERPROFILE || process.env.HOME || ".", "Downloads");

  if (!existsSync(dir)) throw new Error(`Folder not found: ${dir}`);

  const files = readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith(".vtt"))
    .filter((name) => !/ \(\d+\)\.vtt$/i.test(name))
    .map((name) => {
      const match = name.match(/^GMT(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
      return {
        name,
        date: match ? `${match[1]}-${match[2]}-${match[3]}` : "",
        time: match ? `${match[4]}${match[5]}${match[6]}` : "",
      };
    })
    .filter((entry) => entry.date);

  if (files.length === 0) throw new Error(`No .vtt transcripts in ${dir}`);

  const dates = [...new Set(files.map((f) => f.date))].sort();
  const date = args.date ? value(args.date) : dates[dates.length - 1];
  const chosen = files
    .filter((f) => f.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));

  if (chosen.length === 0) {
    throw new Error(`No transcripts dated ${date}. Available dates: ${dates.join(", ")}`);
  }

  const transcripts = chosen.map((entry) => ({
    name: entry.name,
    lines: parseTranscript(readFileSync(join(dir, entry.name), "utf8")),
  }));

  console.log(`Reading ${transcripts.length} transcripts from ${date}`);

  const token = await apiToken(api);
  const res = await fetch(`${api}/api/laurel/eod/report`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ date, transcripts }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Report failed (${res.status})`);
  }
  if (data?.isError) {
    throw new Error(data.email || data.notes || "Report failed.");
  }

  if (args.out) {
    writeFileSync(value(args.out), data.email, "utf8");
    console.log(`\nSaved to ${value(args.out)}`);
  }

  if (args.json) {
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log();
    console.log(data.email);
  }
}

async function importTranscripts(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const dir = args.dir
    ? value(args.dir)
    : join(process.env.USERPROFILE || process.env.HOME || ".", "Downloads");

  const files = readVttFolder(dir);
  if (files.length === 0) throw new Error(`No .vtt transcripts in ${dir}`);

  console.log(`Importing ${files.length} transcripts from ${dir}`);
  const token = await apiToken(api);

  let imported = 0;
  let skipped = 0;

  for (let index = 0; index < files.length; index += 10) {
    const batch = files.slice(index, index + 10).map((entry) => ({
      source: entry.name,
      startedAt: entry.startedAt,
      transcriptLines: entry.lines,
    }));

    const res = await fetch(`${api}/api/laurel/calls/import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ calls: batch }),
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    if (!res.ok) {
      throw new Error(
        data?.error || data?.message || `Import failed (${res.status}): ${String(text).slice(0, 300)}`,
      );
    }

    imported += data?.imported ?? 0;
    skipped += data?.skipped ?? 0;
    console.log(`  ${Math.min(index + 10, files.length)}/${files.length} read`);
  }

  console.log(`\nImported ${imported}, already saved ${skipped}.`);
  console.log("The transcripts are now in the Laurel calls table, so the report and coaching still work if Downloads is emptied.");
}

async function learnFromTranscripts(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const dir = args.dir
    ? value(args.dir)
    : join(process.env.USERPROFILE || process.env.HOME || ".", "Downloads");

  const files = readVttFolder(dir);
  if (files.length === 0) throw new Error(`No .vtt transcripts in ${dir}`);

  console.log(`Learning from ${files.length} transcripts in ${dir}`);
  const token = await apiToken(api);

  const res = await fetch(`${api}/api/laurel/learn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      transcripts: files.map((entry) => ({ name: entry.name, lines: entry.lines })),
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || data?.markdown || `Learning failed (${res.status})`);
  }
  if (data?.isError) {
    throw new Error(data.markdown || data.note || "Learning failed.");
  }

  const markdown = String(data.markdown || "").trim();
  if (!markdown) throw new Error("The model returned an empty section.");

  if (args.out) {
    writeFileSync(value(args.out), markdown + "\n", "utf8");
    console.log(`\nSaved to ${value(args.out)}`);
    return;
  }

  console.log();
  console.log(markdown);
}

function readVttFolder(dir) {
  if (!existsSync(dir)) throw new Error(`Folder not found: ${dir}`);

  return readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith(".vtt"))
    .filter((name) => !/ \(\d+\)\.vtt$/i.test(name))
    .map((name) => {
      const match = name.match(/^GMT(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
      return {
        name,
        date: match ? `${match[1]}-${match[2]}-${match[3]}` : "",
        time: match ? `${match[4]}${match[5]}${match[6]}` : "",
        startedAt: match
          ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`
          : null,
        lines: parseTranscript(readFileSync(join(dir, name), "utf8")),
      };
    })
    .filter((entry) => entry.date);
}

async function attachTranscript(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const callId = Number(value(args.call || args.id || ""));
  const file = args.file ? value(args.file) : "";
  if (!callId) throw new Error("Add --call with the call id.");
  if (!file) throw new Error("Add --file with the .vtt or transcript.");

  const text = readFileSync(file, "utf8");
  const token = await apiToken(api);
  const res = await fetch(`${api}/api/laurel/calls/${callId}/transcript`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text, fileName: basename(file), extract: !args["no-extract"] }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Upload failed (${res.status})`);

  console.log(data.message);
  for (const field of data.extracted || []) {
    if (field.value) console.log(`  ${field.key}: ${field.value}`);
  }
}

async function showStages(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const callId = Number(value(args.call || args.id || ""));
  if (!callId) throw new Error("Add --call with the call id.");

  const token = await apiToken(api);
  const res = await fetch(`${api}/api/laurel/calls/${callId}/workflow`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Could not read stages (${res.status})`);

  if (args.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  const wf = data.workflow || {};
  const mark = (done) => (done ? "[x]" : "[ ]");
  console.log(`Call ${callId} stages`);
  console.log(`${mark(data.hasTranscript)} 1. Transcript captured (${data.lineCount || 0} lines)`);
  console.log(`${mark(wf.scorpionStatus === "done")} 2. Scorpion updated${wf.scorpionLeadSource ? ` (${wf.scorpionLeadSource})` : ""}`);
  console.log(`${mark(wf.retainerSent)} 3. Retainer sent${wf.retainerSentAt ? ` (${wf.retainerSentAt})` : ""}`);
  console.log(`${mark(wf.retainerSigned)} 4. Retainer signed${wf.retainerSignedAt ? ` (${wf.retainerSignedAt})` : ""}`);
  console.log(`${mark(wf.lawmaticsUpdated)} 5. Lawmatics updated${wf.lawmaticsUpdatedAt ? ` (${wf.lawmaticsUpdatedAt})` : ""}`);
  console.log(`\nNext: ${data.nextStage}`);

  if (data.nextStage === "lawmatics" && data.lawmatics) {
    const l = data.lawmatics;
    console.log("\nCopy into Lawmatics:");
    console.log(`  Name: ${[l.firstName, l.lastName].filter(Boolean).join(" ") || "(from intake)"}`);
    console.log(`  Phone: ${l.phone || "(from intake)"}`);
    console.log(`  Zoom caller ID: ${l.zoomCallerId || wf.zoomCallerId || "(add)"}`);
    console.log(`  Lead source: ${l.leadSource || wf.leadSource || "(from Scorpion)"}`);
    console.log(`  AI score: ${l.aiRating || wf.aiRating || "(run assessment)"} ${l.aiScore || wf.aiScore || ""}`.trimEnd());
    console.log(`  Paste under "${l.severanceField}":`);
    console.log(l.assessmentText || wf.assessmentText || "(run the assessment first)");
  }
}

async function recordStage(args) {
  const api = (process.env.LAUREL_API_URL || "https://api.bedifferentpackaging.com").replace(/\/$/, "");
  const callId = Number(value(args.call || args.id || ""));
  if (!callId) throw new Error("Add --call with the call id.");

  let action = null;
  const body = {};

  if (args.scorpion) {
    action = "scorpion";
    body.scorpionLeadSource = args.source ? value(args.source) : "";
    body.leadSource = args.source ? value(args.source) : "";
  } else if (args["retainer-sent"]) {
    action = "retainer_sent";
  } else if (args["retainer-signed"]) {
    action = "retainer_signed";
  } else if (args.lawmatics) {
    action = "lawmatics";
    body.zoomCallerId = args.zoom ? value(args.zoom) : "";
    body.leadSource = args.source ? value(args.source) : "";
    body.aiRating = args.rating ? value(args.rating) : "";
    body.aiScore = args.score ? value(args.score) : "";
  } else if (args.assessment) {
    action = "assessment";
    body.aiRating = args.rating ? value(args.rating) : "";
    body.aiScore = args.score ? value(args.score) : "";
    body.aiSummary = args.summary ? value(args.summary) : "";
    body.assessmentText = args.text ? value(args.text) : "";
  } else {
    throw new Error("Choose --scorpion, --retainer-sent, --retainer-signed, --lawmatics or --assessment.");
  }

  const token = await apiToken(api);
  const res = await fetch(`${api}/api/laurel/calls/${callId}/workflow`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Stage update failed (${res.status})`);

  console.log(`Recorded ${action}. Next stage: ${data.nextStage}`);
}

async function main() {
  const command = process.argv[2];
  const args = parseArgs(process.argv.slice(3));
  const timeoutMs = Number(args.timeout || 180000);

  if (!command || command === "help" || args.help) {
    usage();
    return;
  }

  if (command === "start") {
    await start();
    return;
  }

  if (command === "assess") {
    await assessCase(args);
    return;
  }

  if (command === "eod") {
    await eodReport(args);
    return;
  }

  if (command === "import") {
    await importTranscripts(args);
    return;
  }

  if (command === "learn") {
    await learnFromTranscripts(args);
    return;
  }

  if (command === "attach") {
    await attachTranscript(args);
    return;
  }

  if (command === "stages") {
    await showStages(args);
    return;
  }

  if (command === "record") {
    await recordStage(args);
    return;
  }

  const ws = await connect();

  try {
    switch (command) {
      case "status": {
        const msg = await sendAndWait(ws, "get_status", {}, "status", 10000);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("status", msg);
        break;
      }
      case "signin": {
        const msg = await sendAndWait(ws, "open_signin", {}, "status", 30000);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("status", msg);
        break;
      }
      case "login": {
        const msg = await sendAndWait(ws, "login", {}, "status", 300000);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("status", msg);
        break;
      }
      case "browser": {
        const msg = await sendAndWait(ws, "open_browser", {}, "status", 120000);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("status", msg);
        break;
      }
      case "check": {
        if (!args.phone) throw new Error("Add --phone");
        const msg = await sendAndWait(ws, "check_contact", { phone: value(args.phone) }, "contact_check_result", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("contact_check_result", msg);
        break;
      }
      case "search": {
        if (!args.phone) throw new Error("Add --phone");
        const msg = await sendAndWait(ws, "search_contact", { phone: value(args.phone) }, "search_result", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : console.log(msg.found ? "found" : "not found");
        break;
      }
      case "drop": {
        if (!args.phone) throw new Error("Add --phone");
        const state = mergeDrop(args.phone, args);
        const path = saveSession(args.phone, state);
        console.log(`saved ${path}`);
        console.log(`phone: ${state.phone}${state.name ? ` | name: ${state.name}` : ""}${state.email ? ` | email: ${state.email}` : ""}`);
        if (args.check) {
          const msg = await sendAndWait(ws, "check_contact", { phone: state.phone }, "contact_check_result", timeoutMs);
          summary("contact_check_result", msg);
        }
        break;
      }
      case "show": {
        if (!args.phone) throw new Error("Add --phone");
        console.log(JSON.stringify(loadSession(args.phone), null, 2));
        break;
      }
      case "start-case":
      case "case": {
        if (!args.phone) throw new Error("Add --phone");
        const merged = mergeDrop(args.phone, args);
        saveSession(args.phone, merged);
        await runStartCase(ws, merged, args, timeoutMs);
        break;
      }
      case "update": {
        if (!args.phone) throw new Error("Add --phone");
        const merged = mergeDrop(args.phone, args);
        saveSession(args.phone, merged);
        const result = await runStartCase(ws, merged, args, timeoutMs);
        if (result.check?.found && merged.name && result.check.contactName && merged.name !== result.check.contactName) {
          console.log(`name mismatch: Lawmatics has "${result.check.contactName}", the call notes say "${merged.name}".`);
          console.log("Correct the name in Lawmatics before sending the retainer.");
        }
        if (args.scorpion || args.zoom) {
          console.log("Scorpion and Zoom updates are not automated yet. Add the URL and field labels and this command can drive them.");
        }
        break;
      }
      case "contact": {
        const msg = await sendAndWait(
          ws,
          "create_contact",
          {
            firstName: value(args.first || args["first-name"] || ""),
            lastName: value(args.last || args["last-name"] || ""),
            company: value(args.company || ""),
            email: value(args.email || ""),
            phone: value(args.phone || ""),
            address: value(args.address || ""),
            city: value(args.city || ""),
            state: value(args.state || ""),
            zip: value(args.zip || ""),
          },
          "contact_result",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : console.log(msg.message || "contact created");
        break;
      }
      case "matter": {
        if (!args.title) throw new Error("Add --title");
        const msg = await sendAndWait(
          ws,
          "create_matter",
          {
            caseTitle: value(args.title),
            associatedContact: args.contact ? value(args.contact) : undefined,
            testMode: args.test === undefined ? undefined : args.test === "true" || args.test === true,
          },
          "matter_result",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("matter_result", msg);
        break;
      }
      case "form": {
        const msg = await sendAndWait(ws, "open_intake_form", {}, "form_result", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : console.log(msg.message || "form open");
        break;
      }
      case "prefill": {
        const msg = await sendAndWait(ws, "prefill_standards", {}, "field_results", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("field_results", msg);
        break;
      }
      case "fill":
      case "sync": {
        const formState = readForm(args);
        if (args.standards || command === "fill") {
          const pre = await sendAndWait(ws, "prefill_standards", {}, "field_results", timeoutMs);
          if (args.json) console.log(JSON.stringify(pre, null, 2));
        }
        const msg = await sendAndWait(ws, "sync_all", { formState }, "field_results", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("field_results", msg);
        break;
      }
      case "retainer": {
        requireYes(args, "Sending the retainer");
        const msg = await sendAndWait(
          ws,
          "send_retainer",
          { attorney: args.attorney ? value(args.attorney) : undefined, template: args.template ? value(args.template) : undefined },
          "retainer_result",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("retainer_result", msg);
        break;
      }
      case "save": {
        const msg = await sendAndWait(ws, "save_form", {}, "save_result", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("save_result", msg);
        break;
      }
      case "submit": {
        requireYes(args, "Submitting the intake form");
        const msg = await sendAndWait(ws, "submit_form", {}, "submit_result", timeoutMs);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("submit_result", msg);
        break;
      }
      case "send-lawyers": {
        requireYes(args, "Sending the form to the lawyers");
        if (!args["transcript-file"]) throw new Error("Add --transcript-file");
        const transcript = readFileSync(args["transcript-file"], "utf8");
        const msg = await sendAndWait(
          ws,
          "send_to_lawyers",
          { transcript, fieldLabel: args.label ? value(args.label) : undefined },
          "send_to_lawyers_result",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("send_to_lawyers_result", msg);
        break;
      }
      case "workflow": {
        const formState = readForm(args);
        const msg = await sendAndWait(
          ws,
          "full_workflow",
          {
            phone: args.phone ? value(args.phone) : formState.phone,
            firstName: args.first ? value(args.first) : formState.firstName,
            lastName: args.last ? value(args.last) : formState.lastName,
            email: args.email ? value(args.email) : formState.email,
            company: args.company ? value(args.company) : formState.employerName,
            testMode: args.test === undefined ? undefined : args.test === "true" || args.test === true,
            formState,
          },
          "field_results",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("field_results", msg);
        break;
      }
      case "company": {
        if (!args.name) throw new Error("Add --name");
        const msg = await sendAndWait(ws, "company_lookup", { name: value(args.name) }, "company_lookup_result", timeoutMs);
        console.log(JSON.stringify(msg, null, 2));
        break;
      }
      case "email": {
        if (!args.to || !args.subject) throw new Error("Add --to and --subject");
        const send = Boolean(args.send);
        if (send) requireYes(args, "Sending the email");
        const msg = await sendAndWait(
          ws,
          send ? "send_email" : "draft_email",
          {
            to: value(args.to),
            cc: args.cc ? value(args.cc) : undefined,
            subject: value(args.subject),
            body: args["body-file"] ? readFileSync(value(args["body-file"]), "utf8") : value(args.body || ""),
          },
          "draft_result",
          timeoutMs,
        );
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("draft_result", msg);
        break;
      }
      case "close": {
        const msg = await sendAndWait(ws, "close", {}, "status", 60000);
        args.json ? console.log(JSON.stringify(msg, null, 2)) : summary("status", msg);
        break;
      }
      default:
        throw new Error(`Unknown command: ${command}. Run: node cli.mjs help`);
    }
  } finally {
    ws.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
