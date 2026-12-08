import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhook } from "@/lib/paystack";
import { planForPaystackCode } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PaystackEvent {
  event?: string;
  data?: {
    reference?: string;
    amount?: number;
    currency?: string;
    subscription_code?: string;
    email_token?: string;
    customer?: { customer_code?: string };
    metadata?: { companyId?: string } | string;
    plan?: { plan_code?: string } | string;
  };
}

function planCodeOf(
  plan: { plan_code?: string } | string | undefined
): string | null {
  if (!plan) return null;
  return typeof plan === "string" ? plan : plan.plan_code ?? null;
}

function companyIdOf(event: PaystackEvent): string | null {
  const metadata = event.data?.metadata;
  if (!metadata) return null;
  if (typeof metadata === "string") {
    try {
      return (JSON.parse(metadata) as { companyId?: string }).companyId ?? null;
    } catch {
      return null;
    }
  }
  return metadata.companyId ?? null;
}

/** Subscription lifecycle and charge records. */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");
  if (!verifyWebhook(raw, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(raw) as PaystackEvent;
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const companyId = companyIdOf(event);
  if (!companyId) return NextResponse.json({ ok: true });

  const company = await db.company.findUnique({ where: { id: companyId } });
  if (!company) return NextResponse.json({ ok: true });

  const mapped = planForPaystackCode(planCodeOf(event.data?.plan));

  switch (event.event) {
    case "subscription.create":
      await db.company.update({
        where: { id: companyId },
        data: {
          paystackSubscriptionCode: event.data?.subscription_code ?? null,
          paystackCustomerCode: event.data?.customer?.customer_code ?? null,
          ...(event.data?.email_token
            ? { paystackEmailToken: event.data.email_token }
            : {}),
          ...(mapped
            ? {
                plan: mapped.plan.id,
                monthlyMinutes: mapped.plan.minutes,
                billingInterval: mapped.interval,
              }
            : {}),
        },
      });
      break;

    case "charge.success": {
      const reference = event.data?.reference;
      if (!reference) break;

      await db.payment.upsert({
        where: { reference },
        create: {
          companyId,
          reference,
          amountCents: event.data?.amount ?? 0,
          currency: event.data?.currency ?? "ZAR",
          plan: mapped?.plan.id ?? company.plan,
          interval: mapped?.interval ?? company.billingInterval,
          status: "success",
        },
        update: {
          amountCents: event.data?.amount ?? 0,
          status: "success",
        },
      });
      break;
    }

    case "invoice.payment_failed":
    case "subscription.disable":
      await db.company.update({
        where: { id: companyId },
        data: { plan: "paused" },
      });
      break;

    case "refund.processed": {
      const reference = event.data?.reference;
      if (reference) {
        await db.payment.updateMany({
          where: { reference },
          data: { status: "refunded", refundedAt: new Date() },
        });
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ ok: true });
}
