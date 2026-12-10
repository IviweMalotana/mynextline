import type { CoachCue } from "./coach";

export interface CueContext {
  /** Everything the rep and client have said, plus the company facts supplied. */
  source: string;
  /** Cues already given on this call. */
  previous: string[];
}

export interface CueReport {
  ok: boolean;
  issues: string[];
}

const KINDS = new Set(["ask", "objection", "close", "note"]);

/**
 * The rules the coach prompt promises, checked in code. Used by the eval
 * harness and the tests so "the cue is good" is not just a vibe.
 */
export function validateCues(cues: CoachCue[], context: CueContext): CueReport {
  const issues: string[] = [];
  const source = context.source.toLowerCase();

  if (cues.length === 0) issues.push("no cues");
  if (cues.length > 2) issues.push(`more than two cues (${cues.length})`);

  for (const [index, cue] of cues.entries()) {
    const label = `cue ${index + 1}`;
    const say = (cue.say ?? "").trim();

    if (!say) {
      issues.push(`${label}: empty say`);
      continue;
    }

    if (!KINDS.has(cue.kind)) {
      issues.push(`${label}: unknown kind "${cue.kind}"`);
    }

    if (say.split(/\s+/).length > 25) {
      issues.push(`${label}: say is over 25 words`);
    }

    if (context.previous.some((prev) => prev.trim() === say)) {
      issues.push(`${label}: repeats an earlier cue`);
    }

    // Any number the rep is told to say must already exist in the call or the
    // company facts. This is the "never invent a price" rule.
    const numbers = say.match(/\d[\d.,]*/g) ?? [];
    for (const number of numbers) {
      if (!source.includes(number.toLowerCase())) {
        issues.push(`${label}: number "${number}" does not appear in the source`);
      }
    }

    if (/[£$€]/.test(say) && !/[£$€]/.test(context.source)) {
      issues.push(`${label}: currency symbol not present in the source`);
    }
  }

  return { ok: issues.length === 0, issues };
}
