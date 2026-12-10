import test from "node:test";
import assert from "node:assert/strict";
import { usageState, GRACE_DAYS } from "../src/lib/billing";
import { money, normalizePlanId, planFor } from "../src/lib/plans";

const base = {
  plan: "closer_pro",
  trialEndsAt: null,
  monthlyMinutes: 2000,
  bonusMinutes: 0,
  carryOverMinutes: 0,
  minutesUsed: 100,
};

test("healthy workspace is not blocked", () => {
  const state = usageState(base);
  assert.equal(state.blocked, false);
  assert.equal(state.remaining, 1900);
});

test("paused workspace blocks", () => {
  assert.equal(usageState({ ...base, plan: "paused" }).blocked, true);
});

test("no minutes left blocks", () => {
  assert.equal(usageState({ ...base, minutesUsed: 2000 }).blocked, true);
});

test("a failure inside the grace window keeps access", () => {
  const state = usageState({
    ...base,
    paymentFailedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
  });
  assert.equal(state.pastDue, true);
  assert.equal(state.graceExpired, false);
  assert.equal(state.blocked, false);
});

test("a failure older than the grace window blocks", () => {
  const state = usageState({
    ...base,
    paymentFailedAt: new Date(
      Date.now() - (GRACE_DAYS + 1) * 24 * 60 * 60 * 1000
    ),
  });
  assert.equal(state.graceExpired, true);
  assert.equal(state.blocked, true);
});

test("expired trial blocks", () => {
  const state = usageState({
    ...base,
    plan: "trial",
    trialEndsAt: new Date(Date.now() - 1000),
  });
  assert.equal(state.trialExpired, true);
  assert.equal(state.blocked, true);
});

test("legacy plan ids normalise to the current ladder", () => {
  assert.equal(normalizePlanId("pitch"), "closer");
  assert.equal(normalizePlanId("team"), "closer_pro");
  assert.equal(normalizePlanId("agency"), "closer_elite");
  assert.equal(normalizePlanId("nonsense"), null);
});

test("plan prices are the rand ladder", () => {
  assert.equal(planFor("closer").price, 599);
  assert.equal(planFor("closer_pro").price, 1199);
  assert.equal(planFor("closer_elite").price, 2499);
  assert.equal(planFor(null).id, "trial");
});

test("money formats rand", () => {
  assert.match(money(1199), /^R1[\s,]?199$/);
});
