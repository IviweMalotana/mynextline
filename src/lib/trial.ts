import { db } from "./db";
import { env } from "./env";

export interface TrialCallState {
  trial: boolean;
  used: number;
  limit: number;
  allowed: boolean;
}

/**
 * A trial includes a handful of live calls, not just minutes. A hung-up call
 * still costs provider time, so the count is the real brake on trial spend.
 */
export async function trialCallState(companyId: string): Promise<TrialCallState> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { plan: true },
  });

  if (!company || company.plan !== "trial") {
    return { trial: false, used: 0, limit: env.TRIAL_CALLS, allowed: true };
  }

  const used = await db.session.count({
    where: { companyId, mode: "coach" },
  });

  return {
    trial: true,
    used,
    limit: env.TRIAL_CALLS,
    allowed: used < env.TRIAL_CALLS,
  };
}
