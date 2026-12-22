import test from "node:test";
import assert from "node:assert/strict";
import { combineWhere, parseCoachingFilter } from "../src/lib/sessions-filter";

test("missing or unknown coaching filter falls back to All", () => {
  assert.equal(parseCoachingFilter(undefined), "all");
  assert.equal(parseCoachingFilter(""), "all");
  assert.equal(parseCoachingFilter("qa"), "all");
  assert.equal(parseCoachingFilter(["coached", "all"]), "coached");
});

test("Coached restricts the query to calls with a recorded coaching status", () => {
  assert.deepEqual(combineWhere("co1", "coached"), {
    companyId: "co1",
    mode: "coach",
  });
});

test("All keeps every call, including ones with no coaching status", () => {
  const where = combineWhere("co1", "all");
  assert.deepEqual(where, { companyId: "co1" });
  assert.ok(!("mode" in where));
});

test("coaching predicate combines with the existing workspace scope", () => {
  const where = combineWhere("co2", parseCoachingFilter("coached"));
  assert.equal(where.companyId, "co2");
  assert.equal(where.mode, "coach");
});
