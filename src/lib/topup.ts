import { db } from "./db";
import { addMinutes } from "./meter";

/**
 * Credit a bought minute pack exactly once. Paystack sends both a verified
 * callback and a charge.success webhook for the same reference, and they can
 * arrive in either order, so the Payment row's unique reference is the
 * idempotency key: the request that creates it credits the minutes.
 */
export async function creditTopUp(args: {
  companyId: string;
  reference: string;
  amountCents: number;
  currency: string;
  minutes: number;
}): Promise<boolean> {
  if (!args.minutes || args.minutes <= 0) return false;

  const existing = await db.payment.findUnique({
    where: { reference: args.reference },
    select: { id: true },
  });
  if (existing) return false;

  try {
    await db.payment.create({
      data: {
        companyId: args.companyId,
        reference: args.reference,
        amountCents: args.amountCents,
        currency: args.currency,
        plan: null,
        interval: "once",
        status: "success",
        note: `Top-up: ${args.minutes} minutes`,
      },
    });
  } catch {
    // Unique reference: the callback or the webhook already handled it.
    return false;
  }

  await addMinutes(args.companyId, args.minutes, "topup", {
    amountCents: args.amountCents,
    reference: args.reference,
    note: `Bought ${args.minutes} minutes`,
  });

  return true;
}
