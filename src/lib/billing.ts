import { isTrialExpired, planFor } from "./plans";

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
    blocked: paused || trialExpired || remaining <= 0,
    percent: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100,
  };
}
