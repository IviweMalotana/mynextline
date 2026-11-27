import { isTrialExpired, planFor } from "./plans";

export interface UsageState {
  planName: string;
  planId: string;
  limit: number;
  used: number;
  remaining: number;
  trialExpired: boolean;
  blocked: boolean;
  paused: boolean;
}

export function usageState(company: {
  plan: string;
  trialEndsAt: Date | null;
  monthlyMinutes: number;
  minutesUsed: number;
}): UsageState {
  const plan = planFor(company.plan);
  const limit = company.monthlyMinutes || plan.minutes;
  const trialExpired = plan.id === "trial" && isTrialExpired(company.trialEndsAt);
  const paused = company.plan === "paused";
  const remaining = Math.max(0, limit - company.minutesUsed);
  return {
    planName: plan.name,
    planId: plan.id,
    limit,
    used: company.minutesUsed,
    remaining,
    trialExpired,
    paused,
    blocked: paused || trialExpired || remaining <= 0,
  };
}
