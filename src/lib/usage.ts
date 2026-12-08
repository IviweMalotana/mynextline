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

/** Record provider spend for cost reporting. It never moves the minute wallet. */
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
