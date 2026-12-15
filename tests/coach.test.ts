import test from "node:test";
import assert from "node:assert/strict";
import { validateCues } from "../src/lib/coaching/validate";
import { coachTurn } from "../src/lib/coaching/coach";
import { COACH_FIXTURES } from "../src/lib/coaching/fixtures";
import { DEFAULT_PLAYBOOK } from "../src/lib/coaching/playbook";

const cue = (say: string, kind: "ask" | "objection" | "close" | "note" = "ask") => ({
  kind,
  title: "Next move",
  say,
});

test("accepts one short cue", () => {
  const report = validateCues([cue("What does that cost you every month?")], {
    source: "Client: it is expensive",
    previous: [],
  });
  assert.equal(report.ok, true, report.issues.join(", "));
});

test("rejects more than two cues", () => {
  const report = validateCues([cue("One?"), cue("Two?"), cue("Three?")], {
    source: "",
    previous: [],
  });
  assert.equal(report.ok, false);
  assert.match(report.issues.join(" "), /more than two/);
});

test("rejects a number that is not in the source", () => {
  const report = validateCues([cue("We can do it for 4999 rand.")], {
    source: "Client: that is too expensive",
    previous: [],
  });
  assert.equal(report.ok, false);
  assert.match(report.issues.join(" "), /4999/);
});

test("allows a number that came from the files", () => {
  const report = validateCues([cue("The plan is R599 a month.")], {
    source: "Pricing: the plan is R599 a month.",
    previous: [],
  });
  assert.equal(report.ok, true, report.issues.join(", "));
});

test("rejects a repeated cue", () => {
  const say = "What would it need to be worth?";
  const report = validateCues([cue(say)], { source: "", previous: [say] });
  assert.equal(report.ok, false);
  assert.match(report.issues.join(" "), /repeats/);
});

test("rejects a cue over 25 words", () => {
  const long = "word ".repeat(26).trim();
  const report = validateCues([cue(long)], { source: "", previous: [] });
  assert.equal(report.ok, false);
  assert.match(report.issues.join(" "), /over 25 words/);
});

test("acknowledges an upset client before anything else", async () => {
  const result = await coachTurn({
    transcript: [
      "Client: This is the second time it has broken this week and I am fed up.",
    ],
    playbook: DEFAULT_PLAYBOOK,
    companyId: "test",
    previous: [],
    factsOverride: "Support replies within one business day.",
  });
  assert.match(result.cues[0].say.toLowerCase(), /sorry/);
});

for (const fixture of COACH_FIXTURES) {
  test(`fixture: ${fixture.name}`, async () => {
    const result = await coachTurn({
      transcript: fixture.transcript,
      playbook: DEFAULT_PLAYBOOK,
      companyId: "test",
      previous: [],
      factsOverride: fixture.facts,
    });

    assert.ok(result.cues.length >= 1, "expected at least one cue");
    assert.ok(result.cues.length <= 2, "expected at most two cues");

    const report = validateCues(result.cues, {
      source: `${fixture.transcript.join("\n")}\n${fixture.facts}`,
      previous: [],
    });
    assert.equal(report.ok, true, report.issues.join(", "));
  });
}

test("dedupeCues drops a repeated line regardless of punctuation or case", async () => {
  const { dedupeCues } = await import("../src/lib/coaching/coach");
  const result = dedupeCues(
    [
      { kind: "ask", title: "Find the gap", say: "What is the current setup not doing for you?" },
      { kind: "ask", title: "Quantify", say: "What does this cost you every month?" },
    ],
    ["What is the current setup not doing for you"]
  );
  assert.deepEqual(
    result.map((c) => c.say),
    ["What does this cost you every month?"]
  );
});
