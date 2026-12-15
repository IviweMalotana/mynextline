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

test("the product is free: no wallet state blocks coaching", () => {
  const healthy = usageState(base);
  assert.equal(healthy.blocked, false);
  assert.equal(healthy.planName, "Free");

  const cases = [
    { ...base, plan: "paused" },
    { ...base, minutesUsed: 999_999 },
    { ...base, plan: "trial", trialEndsAt: new Date(Date.now() - 1000) },
    {
      ...base,
      paymentFailedAt: new Date(Date.now() - (GRACE_DAYS + 1) * 24 * 60 * 60 * 1000),
    },
  ];
  for (const company of cases) {
    const state = usageState(company);
    assert.equal(state.blocked, false);
    assert.equal(state.trialExpired, false);
    assert.equal(state.paused, false);
    assert.equal(state.remaining > 0, true);
  }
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
