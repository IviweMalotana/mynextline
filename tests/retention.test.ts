import test from "node:test";
import assert from "node:assert/strict";
import { retentionCutoffs } from "../src/lib/retention-window";

const DAY = 24 * 60 * 60 * 1000;

test("retention cutoffs default to a year of transcripts", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const cutoffs = retentionCutoffs(now);

  assert.equal(cutoffs.transcripts.getTime(), now.getTime() - 365 * DAY);
  assert.equal(cutoffs.usage.getTime(), now.getTime() - 730 * DAY);
  assert.equal(cutoffs.ledger.getTime(), now.getTime() - 730 * DAY);
  assert.equal(cutoffs.sso.getTime(), now.getTime() - DAY);
  assert.ok(cutoffs.transcripts > cutoffs.usage);
});

test("retention cutoffs follow a custom window", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const cutoffs = retentionCutoffs(now, {
    transcripts: 30,
    usage: 60,
    ledger: 90,
  });

  assert.equal(cutoffs.transcripts.getTime(), now.getTime() - 30 * DAY);
  assert.equal(cutoffs.usage.getTime(), now.getTime() - 60 * DAY);
  assert.equal(cutoffs.ledger.getTime(), now.getTime() - 90 * DAY);
});
