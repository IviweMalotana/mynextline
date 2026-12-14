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
  // The product is free and unmetered for the customer. Usage is still recorded
  // for the owner's provider-cost view, but nothing is gated or billed.
  return {
    planName: "Free",
    planId: "free",
    included: 0,
    bonus: 0,
    carry: 0,
    limit: 0,
    used: Math.max(0, company.minutesUsed),
    remaining: Number.MAX_SAFE_INTEGER,
    trialExpired: false,
    blocked: false,
    paused: false,
    pastDue: false,
    graceExpired: false,
    graceEndsAt: null,
    percent: 0,
  };
}
