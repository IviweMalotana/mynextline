import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyTransaction } from "@/lib/paystack";
import { TOP_UPS, planForPaystackCode } from "@/lib/plans";
import { creditTopUp } from "@/lib/topup";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function back(query: string): NextResponse {
  const base = env.APP_URL.replace(/\/+$/, "");
  return NextResponse.redirect(`${base}/app/billing?${query}`);
}

/**
 * Paystack sends the customer back here after checkout. The query string is not
 * trusted: the reference is verified against Paystack before anything changes.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const reference =
    url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";

  if (!reference) return back("failed=1");

  const verified = await verifyTransaction(reference);
  if (!verified || verified.status !== "success" || !verified.companyId) {
    return back("failed=1");
  }

  const company = await db.company.findUnique({
    where: { id: verified.companyId },
    select: { id: true },
  });
  if (!company) return back("failed=1");

  // A minute pack is a one-off charge: credit the wallet once, then stop.
  if (verified.topupMinutes && verified.topupMinutes > 0) {
    const pack = TOP_UPS.find((item) => item.minutes === verified.topupMinutes);
    if (!pack || pack.price * 100 !== verified.amount) {
      console.error(
        "[billing] top-up amount mismatch",
        verified.reference,
        verified.amount,
        pack?.price
      );
      return back("topupFailed=1");
    }

    await creditTopUp({
      companyId: company.id,
      reference: verified.reference,
      amountCents: verified.amount,
      currency: verified.currency,
      minutes: verified.topupMinutes,
    });
    return back("topup=ok");
  }

  const mapped = planForPaystackCode(verified.planCode);

  // The plan is only granted when the amount matches the published price. A
  // misconfigured plan code must not silently sell a cheaper plan.
  if (mapped && mapped.plan.price * 100 !== verified.amount) {
    console.error(
      "[billing] plan amount mismatch",
      verified.reference,
      verified.amount,
      mapped.plan.price * 100
    );
    return back("failed=1");
  }

  await db.company.update({
    where: { id: company.id },
    data: {
      paystackCustomerCode: verified.customerCode,
      ...(mapped
        ? {
            plan: mapped.plan.id,
            monthlyMinutes: mapped.plan.minutes,
            billingInterval: mapped.interval,
            minutesUsed: 0,
            carryOverMinutes: 0,
            periodStartedAt: new Date(),
          }
        : {}),
      cancelAtPeriodEnd: false,
      paymentFailedAt: null,
    },
  });

  await db.payment.upsert({
    where: { reference: verified.reference },
    create: {
      companyId: company.id,
      reference: verified.reference,
      amountCents: verified.amount,
      currency: verified.currency,
      plan: mapped?.plan.id ?? null,
      interval: mapped?.interval ?? "month",
      status: "success",
    },
    update: {
      amountCents: verified.amount,
      currency: verified.currency,
      status: "success",
    },
  });

  return NextResponse.redirect(`${env.APP_URL.replace(/\/+$/, "")}/app/billing?paid=1`);
}
