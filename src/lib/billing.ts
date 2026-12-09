import { isTrialExpired, planFor } from "./plans";

/** Days a workspace keeps access after a failed payment before it is paused. */
export const GRACE_DAYS = 5;

export interface UsageState {
  planName: string;
  planId: string;
  /** Plan grant for this period. */
  included: number;
  /** Credits bought or granted; they survive the period. */
  bonus: number;
  /** Unused plan minutes carried once from the last period. */
  carry: number;
  /** included + bonus + carry. */
  limit: number;
  used: number;
  remaining: number;
  trialExpired: boolean;
  blocked: boolean;
  paused: boolean;
  /** A renewal charge failed and the workspace is inside the grace window. */
  pastDue: boolean;
  /** The grace window has passed; access stops until the card is fixed. */
  graceExpired: boolean;
  graceEndsAt: Date | null;
  /** Share of the wallet used, 0-100, for meters. */
  percent: number;
}

export function usageState(company: {
  plan: string;
  trialEndsAt: Date | null;
  monthlyMinutes: number;
  bonusMinutes: number;
  carryOverMinutes: number;
  minutesUsed: number;
  paymentFailedAt?: Date | null;
}): UsageState {
  const plan = planFor(company.plan);
  const included = company.monthlyMinutes || plan.minutes;
  const bonus = company.bonusMinutes;
  const carry = company.carryOverMinutes;
  const limit = Math.max(0, included + bonus + carry);
  const used = Math.max(0, company.minutesUsed);
  const trialExpired = plan.id === "trial" && isTrialExpired(company.trialEndsAt);
  const paused = company.plan === "paused";
  const remaining = Math.max(0, limit - used);

  const pastDueAt = company.paymentFailedAt ?? null;
  const graceEndsAt = pastDueAt
    ? new Date(pastDueAt.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000)
    : null;
  const graceExpired = Boolean(graceEndsAt && graceEndsAt.getTime() < Date.now());

  return {
    planName: paused ? "Paused" : plan.name,
    planId: plan.id,
    included,
    bonus,
    carry,
    limit,
    used,
    remaining,
    trialExpired,
    paused,
    pastDue: Boolean(pastDueAt) && !graceExpired && !paused,
    graceExpired,
    graceEndsAt,
    blocked: paused || trialExpired || remaining <= 0 || graceExpired,
    percent: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100,
  };
}
