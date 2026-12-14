import test from "node:test";
import assert from "node:assert/strict";
import { parseRecap } from "../src/lib/coaching/recap";

test("parses a stored recap", () => {
  const recap = parseRecap(
    JSON.stringify({
      kind: "recap",
      summary: "The client liked the plan.",
      objections: ["Price"],
      nextSteps: ["Send the proposal"],
      generatedBy: "deepseek",
    })
  );
  assert.equal(recap?.summary, "The client liked the plan.");
  assert.deepEqual(recap?.objections, ["Price"]);
  assert.deepEqual(recap?.nextSteps, ["Send the proposal"]);
  assert.equal(recap?.generatedBy, "deepseek");
});

test("refuses a message that is not a recap", () => {
  assert.equal(parseRecap(JSON.stringify({ cues: [] })), null);
  assert.equal(parseRecap("not json"), null);
});

test("drops non-string entries and caps the lists", () => {
  const recap = parseRecap(
    JSON.stringify({
      kind: "recap",
      summary: "x",
      objections: ["a", 1, null, "b", "c", "d", "e"],
      nextSteps: ["one", {}, "two", "three", "four"],
    })
  );
  assert.deepEqual(recap?.objections, ["a", "b", "c", "d"]);
  assert.deepEqual(recap?.nextSteps, ["one", "two", "three"]);
});
