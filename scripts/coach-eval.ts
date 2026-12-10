/**
 * Coach eval: runs the fixtures through the real coach turn and checks the
 * promises the prompt makes — at most two cues, short, no invented numbers, no
 * repetition.
 *
 *   npm run eval:coach
 *
 * With an AI key configured it exercises the model. Without one it exercises
 * the rule-based fallback, which is what the keyless demo uses.
 */

import { coachTurn } from "../src/lib/coaching/coach";
import { validateCues } from "../src/lib/coaching/validate";
import { COACH_FIXTURES } from "../src/lib/coaching/fixtures";
import { DEFAULT_PLAYBOOK } from "../src/lib/coaching/playbook";

async function main() {
  let failed = 0;

  console.log(`Running ${COACH_FIXTURES.length} coach fixtures…\n`);

  for (const fixture of COACH_FIXTURES) {
    const result = await coachTurn({
      transcript: fixture.transcript,
      playbook: DEFAULT_PLAYBOOK,
      companyId: "eval",
      previous: [],
      factsOverride: fixture.facts,
    });

    const report = validateCues(result.cues, {
      source: `${fixture.transcript.join("\n")}\n${fixture.facts}`,
      previous: [],
    });

    const label = report.ok ? "PASS" : "FAIL";
    if (!report.ok) failed += 1;

    console.log(`${label}  ${fixture.name}  (${result.model})`);
    for (const cue of result.cues) {
      console.log(`      [${cue.kind}] ${cue.say}`);
      if (cue.why) console.log(`      why: ${cue.why}`);
    }
    for (const issue of report.issues) console.log(`      ! ${issue}`);
    console.log("");
  }

  console.log(failed === 0 ? "All fixtures passed." : `${failed} fixture(s) failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
