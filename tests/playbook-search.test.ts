import test from "node:test";
import assert from "node:assert/strict";
import {
  filterSuggestedResponses,
  suggestedResponses,
} from "../src/lib/coaching/suggestions";

const LINES = [
  "Ask directly: \"Do you want to move forward?\"",
  "Follow up next week if they need to think about it.",
  "\"That is usually a sign this is worth fixing.\"",
];

test("only bullet and numbered lines are suggested responses", () => {
  const content = [
    "# Coaching style",
    "## Discovery",
    "1. Goal: \"What are you trying to fix?\"",
    "- Ask: \"Compared with what?\"",
    "### \"It is too expensive\"",
  ].join("\n");
  assert.deepEqual(suggestedResponses(content), [
    "Goal: \"What are you trying to fix?\"",
    "Ask: \"Compared with what?\"",
  ]);
});

test("an empty search shows every suggested response", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, ""), LINES);
  assert.deepEqual(filterSuggestedResponses(LINES, "   "), LINES);
});

test("matching ignores capitalisation", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, "FOLLOW UP"), [LINES[1]]);
});

test("partial words match", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, "foll"), [LINES[1]]);
});

test("leading and trailing spaces are ignored", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, "  move forward  "), [LINES[0]]);
});

test("every typed word must appear", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, "think follow"), [LINES[1]]);
  assert.deepEqual(filterSuggestedResponses(LINES, "follow expensive"), []);
});

test("a search that matches nothing returns an empty list", () => {
  assert.deepEqual(filterSuggestedResponses(LINES, "zzzz"), []);
});
