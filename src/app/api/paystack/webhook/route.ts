import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhook } from "@/lib/paystack";
import { planForPaystackCode } from "@/lib/plans";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PaystackEvent {
  event?: string;
  data?: {
    id?: number | string;
    reference?: string;
    amount?: number;
    currency?: string;
    subscription_code?: string;
    email_token?: string;
    customer?: { customer_code?: string; email?: string };
    metadata?: { companyId?: string; [key: string]: unknown } | string;
    plan?: { plan_code?: string } | string;
  };
}

function planCodeOf(
  plan: { plan_code?: string } | string | undefined
): string | null {
  if (!plan) return null;
  return typeof plan === "string" ? plan : plan.plan_code ?? null;
}

function metadataOf(metadata: unknown): { companyId?: string } {
  if (!metadata) return {};
  if (typeof metadata === "string") {
    try {
      return JSON.parse(metadata) as { companyId?: string };
    } catch {
      return {};
    }
  }
  return metadata as { companyId?: string };
}

/**
 * Every Paystack event for the whole account arrives here (one webhook URL per
 * mode). Sales Assist handles its own plans and charges, and forwards anything
 * else to the Baton service so a single account can bill both products.
 *
 * Every event is written to PaymentEvent first, which is the attribution
 * ledger: what was paid, to which product, and whether it was delivered.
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

  const data = event.data ?? {};
  const eventName = event.event ?? "unknown";
  const metadata = metadataOf(data.metadata);
  const companyId = typeof metadata.companyId === "string" ? metadata.companyId : null;
  const mapped = planForPaystackCode(planCodeOf(data.plan));
  const reference =
    data.reference ??
    (data.id !== undefined && data.id !== null ? String(data.id) : null);

  const key =
    reference ??
    (data.subscription_code ?? crypto.randomUUID());

  const dedupeKey = `${eventName}:${key}`;

  const existing = await db.paymentEvent.findUnique({ where: { key: dedupeKey } });
  if (existing && existing.status !== "failed") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  // Ours when the plan code is one of ours, or the metadata names a workspace
  // that exists here. Everything else belongs to another product.
  let isSales = Boolean(mapped);
  if (!isSales && companyId) {
    const company = await db.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    isSales = Boolean(company);
  }

  const record = {
    product: isSales ? "sales" : "baton",
    event: eventName,
    reference,
    amount: typeof data.amount === "number" ? data.amount : null,
    currency: typeof data.currency === "string" ? data.currency : null,
    companyId: isSales ? companyId : null,
  };

  if (!isSales) {
    const delivered = await forwardToBaton(raw, signature);
    await db.paymentEvent.upsert({
      where: { key: dedupeKey },
      create: {
        key: dedupeKey,
        ...record,
        status: delivered ? "forwarded" : "failed",
        note: delivered ? "Forwarded to Baton" : `Could not reach ${env.BATON_WEBHOOK_URL}`,
      },
      update: {
        status: delivered ? "forwarded" : "failed",
        note: delivered ? "Forwarded to Baton" : `Could not reach ${env.BATON_WEBHOOK_URL}`,
      },
    });

    if (!delivered) {
      // Ask Paystack to retry; the row is marked failed and will be retried.
      return NextResponse.json({ error: "forward failed" }, { status: 502 });
    }

    return NextResponse.json({ ok: true, forwarded: true });
  }

  try {
    await handleSalesEvent(event, companyId, mapped);
  } catch (error) {
    await db.paymentEvent.upsert({
      where: { key: dedupeKey },
      create: {
        key: dedupeKey,
        ...record,
        status: "failed",
        note: (error as Error).message,
      },
      update: { status: "failed", note: (error as Error).message },
    });
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }

  await db.paymentEvent.upsert({
    where: { key: dedupeKey },
    create: { key: dedupeKey, ...record, status: "processed" },
    update: { status: "processed", note: null },
  });

  return NextResponse.json({ ok: true });
}

async function forwardToBaton(
  raw: string,
  signature: string | null
): Promise<boolean> {
  try {
    const res = await fetch(env.BATON_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(signature ? { "x-paystack-signature": signature } : {}),
      },
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch (error) {
    console.error("[paystack] forward failed", (error as Error).message);
    return false;
  }
}

async function handleSalesEvent(
  event: PaystackEvent,
  companyId: string | null,
  mapped: ReturnType<typeof planForPaystackCode>
): Promise<void> {
  const data = event.data ?? {};

  switch (event.event) {
    case "subscription.create": {
      if (!companyId) return;
      await db.company.update({
        where: { id: companyId },
        data: {
          paystackSubscriptionCode: data.subscription_code ?? null,
          paystackCustomerCode: data.customer?.customer_code ?? null,
          ...(data.email_token ? { paystackEmailToken: data.email_token } : {}),
          ...(mapped
            ? {
                plan: mapped.plan.id,
                monthlyMinutes: mapped.plan.minutes,
                billingInterval: mapped.interval,
              }
            : {}),
        },
      });
      return;
    }

    case "charge.success": {
      if (!companyId || !data.reference) return;
      const company = await db.company.findUnique({
        where: { id: companyId },
        select: { plan: true, billingInterval: true },
      });
      await db.payment.upsert({
        where: { reference: data.reference },
        create: {
          companyId,
          reference: data.reference,
          amountCents: data.amount ?? 0,
          currency: data.currency ?? "ZAR",
          plan: mapped?.plan.id ?? company?.plan ?? null,
          interval: mapped?.interval ?? company?.billingInterval ?? "month",
          status: "success",
        },
        update: { amountCents: data.amount ?? 0, status: "success" },
      });
      return;
    }

    case "invoice.payment_failed":
    case "subscription.disable": {
      if (!companyId) return;
      await db.company.update({
        where: { id: companyId },
        data: { plan: "paused" },
      });
      return;
    }

    case "refund.processed": {
      if (!data.reference) return;
      await db.payment.updateMany({
        where: { reference: data.reference },
        data: { status: "refunded", refundedAt: new Date() },
      });
      return;
    }

    default:
      return;
  }
}
