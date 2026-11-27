import { env } from "./env";
import { db } from "./db";

export interface UsageInput {
  kind: "coach" | "chat" | "transcribe";
  seconds?: number;
  tokensIn?: number;
  tokensOut?: number;
}

/** Estimated provider cost for one call, in USD. */
export function estimateCost(input: UsageInput): number {
  const tokensIn = input.tokensIn ?? 0;
  const tokensOut = input.tokensOut ?? 0;
  const minutes = (input.seconds ?? 0) / 60;
  return (
    (tokensIn / 1_000_000) * env.DEEPSEEK_USD_PER_MTOK_IN +
    (tokensOut / 1_000_000) * env.DEEPSEEK_USD_PER_MTOK_OUT +
    minutes * env.DEEPGRAM_USD_PER_MIN
  );
}

/** Record one paid call. Minutes are only counted on session end. */
export async function recordUsage(companyId: string, input: UsageInput): Promise<void> {
  await db.usageEvent.create({
    data: {
      companyId,
      kind: input.kind,
      seconds: Math.max(0, Math.round(input.seconds ?? 0)),
      tokensIn: Math.max(0, Math.round(input.tokensIn ?? 0)),
      tokensOut: Math.max(0, Math.round(input.tokensOut ?? 0)),
      costUsd: estimateCost(input),
    },
  });
}

/** Add coached time and roll the billing period when a month has passed. */
export async function addCoachedSeconds(companyId: string, seconds: number): Promise<void> {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { periodStartedAt: true },
  });
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const rollover = company && company.periodStartedAt < monthAgo;

  await db.company.update({
    where: { id: companyId },
    data: rollover
      ? { minutesUsed: minutes, periodStartedAt: new Date() }
      : { minutesUsed: { increment: minutes } },
  });

  await recordUsage(companyId, { kind: "coach", seconds });
}
