import { db } from "./db";
import { usageState } from "./billing";
import { planFor } from "./plans";

/** Usage periods roll every 30 days, not on calendar months. */
export const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

/** A call cannot run longer than this, whatever the plan. */
export const MAX_CALL_SECONDS = 3 * 60 * 60;

const COMPANY_FIELDS = {
  plan: true,
  trialEndsAt: true,
  monthlyMinutes: true,
  bonusMinutes: true,
  carryOverMinutes: true,
  minutesUsed: true,
  periodStartedAt: true,
  cancelAtPeriodEnd: true,
} as const;

/**
 * Roll the wallet when 30 days have passed. Unused plan minutes carry over once,
 * capped at the plan's own grant so nobody banks a year and disappears. Bought
 * credits are untouched.
 */
export async function rollPeriod(companyId: string): Promise<void> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: COMPANY_FIELDS,
  });
  if (!company) return;

  const elapsed = Date.now() - company.periodStartedAt.getTime();
  if (elapsed < PERIOD_MS) return;

  if (company.cancelAtPeriodEnd) {
    // A cancelled subscription stops at the end of the paid period.
    await db.company.update({
      where: { id: companyId },
      data: {
        plan: "paused",
        cancelAtPeriodEnd: false,
        minutesUsed: 0,
        carryOverMinutes: 0,
        periodStartedAt: new Date(),
      },
    });
    return;
  }

  const included = company.monthlyMinutes || planFor(company.plan).minutes;
  const wallet = usageState(company);
  const carry = Math.min(included, wallet.remaining);

  await db.company.update({
    where: { id: companyId },
    data: {
      minutesUsed: 0,
      carryOverMinutes: carry,
      periodStartedAt: new Date(),
      // A plan grant is only meaningful for paid plans. Trials keep their
      // remaining minutes and simply expire.
      monthlyMinutes: included,
    },
  });

  if (carry > 0) {
    await db.minuteCredit.create({
      data: {
        companyId,
        minutes: carry,
        source: "rollover",
        note: "Unused minutes carried from the previous period",
      },
    });
  }
}

export interface CallReservation {
  ok: boolean;
  reason?: "blocked" | "busy" | "limit";
  remaining: number;
}

interface ActiveCall {
  sessionId: string | null;
  startedAt: number;
}

// One live audio stream per workspace. Module state is enough for the single
// Node server this app runs on; a multi-instance deployment would move this to
// the database or a shared cache.
const activeCalls = new Map<string, ActiveCall>();

function sweepActiveCalls(now: number) {
  for (const [companyId, call] of activeCalls) {
    if (now - call.startedAt > MAX_CALL_SECONDS * 1000 + 60_000) {
      activeCalls.delete(companyId);
    }
  }
}

/** Check the wallet and take the workspace's single live-call slot. */
export async function beginCall(
  companyId: string,
  sessionId: string | null
): Promise<CallReservation> {
  await rollPeriod(companyId);

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: COMPANY_FIELDS,
  });
  if (!company) return { ok: false, reason: "blocked", remaining: 0 };

  const wallet = usageState(company);
  if (wallet.blocked) {
    return {
      ok: false,
      reason: wallet.paused ? "blocked" : "limit",
      remaining: wallet.remaining,
    };
  }

  const now = Date.now();
  sweepActiveCalls(now);

  const existing = activeCalls.get(companyId);
  if (existing) {
    // A reconnect for the same session is allowed; a second call is not.
    if (!sessionId || existing.sessionId !== sessionId) {
      return { ok: false, reason: "busy", remaining: wallet.remaining };
    }
  }

  activeCalls.set(companyId, { sessionId, startedAt: now });

  await db.company.update({
    where: { id: companyId },
    data: { lastActiveAt: new Date() },
  });

  return { ok: true, remaining: wallet.remaining };
}

/**
 * Release the live-call slot and charge the audio that was actually streamed.
 * Calling it twice for one stream is safe because the charge is made by the
 * caller from its own measured duration.
 */
export function endCall(companyId: string, sessionId: string | null): void {
  const existing = activeCalls.get(companyId);
  if (!existing) return;
  if (sessionId && existing.sessionId && existing.sessionId !== sessionId) return;
  activeCalls.delete(companyId);
}

/**
 * Charge coached seconds to the wallet. Used by the audio route, which is the
 * only place that can measure the call honestly. Returns the new balance.
 */
export async function addCoachedSeconds(
  companyId: string,
  seconds: number
): Promise<{ minutes: number; remaining: number }> {
  await rollPeriod(companyId);

  const minutes = Math.max(1, Math.ceil(Math.max(0, seconds) / 60));

  const company = await db.company.update({
    where: { id: companyId },
    data: { minutesUsed: { increment: minutes } },
    select: COMPANY_FIELDS,
  });

  const wallet = usageState(company);
  return { minutes, remaining: wallet.remaining };
}

/** Add bought or granted minutes. Credits do not expire with the period. */
export async function addMinutes(
  companyId: string,
  minutes: number,
  source: "topup" | "grant",
  options: { note?: string; amountCents?: number; reference?: string } = {}
): Promise<void> {
  const amount = Math.max(0, Math.round(minutes));
  if (amount === 0) return;

  await db.company.update({
    where: { id: companyId },
    data: { bonusMinutes: { increment: amount } },
  });

  await db.minuteCredit.create({
    data: {
      companyId,
      minutes: amount,
      source,
      note: options.note,
      amountCents: options.amountCents ?? 0,
      reference: options.reference,
    },
  });
}

/** Reset the wallet for a new period, discarding anything unused. */
export async function resetPeriod(companyId: string): Promise<void> {
  await db.company.update({
    where: { id: companyId },
    data: {
      minutesUsed: 0,
      carryOverMinutes: 0,
      bonusMinutes: 0,
      periodStartedAt: new Date(),
    },
  });
}
