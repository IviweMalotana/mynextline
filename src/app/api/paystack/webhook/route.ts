import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhook } from "@/lib/paystack";
import { PLANS, type PlanId } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PaystackEvent {
  event?: string;
  data?: {
    subscription_code?: string;
    customer?: { customer_code?: string };
    metadata?: { companyId?: string };
    plan?: { plan_code?: string };
  };
}

/**
 * Subscription lifecycle. The plan itself is set on checkout success by plan
 * code; this endpoint keeps the workspace in sync after that.
 */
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

  const companyId = event.data?.metadata?.companyId;
  if (!companyId) return NextResponse.json({ ok: true });

  const company = await db.company.findUnique({ where: { id: companyId } });
  if (!company) return NextResponse.json({ ok: true });

  switch (event.event) {
    case "subscription.create":
      const planCode = event.data?.plan?.plan_code;
      const matched = (Object.values(PLANS) as { id: PlanId; paystackPlan: string; minutes: number }[]).find(
        (p) => p.paystackPlan && p.paystackPlan === planCode
      );
      await db.company.update({
        where: { id: companyId },
        data: {
          paystackSubscriptionCode: event.data?.subscription_code ?? null,
          paystackCustomerCode: event.data?.customer?.customer_code ?? null,
          ...(matched ? { plan: matched.id, monthlyMinutes: matched.minutes } : {}),
        },
      });
      break;
    case "invoice.payment_failed":
    case "subscription.disable":
      await db.company.update({
        where: { id: companyId },
        data: { plan: "paused" },
      });
      break;
    default:
      break;
  }

  return NextResponse.json({ ok: true });
}
