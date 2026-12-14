import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendManageEmail, verifyWebhook } from "@/lib/paystack";
import { planForPaystackCode } from "@/lib/plans";
import { TOP_UPS } from "@/lib/plans";
import { creditTopUp } from "@/lib/topup";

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

function metadataOf(metadata: unknown): {
  companyId?: string;
  topupMinutes?: number;
} {
  if (!metadata) return {};
  if (typeof metadata === "string") {
    try {
      return JSON.parse(metadata) as { companyId?: string; topupMinutes?: number };
    } catch {
      return {};
    }
  }
  return metadata as { companyId?: string; topupMinutes?: number };
}

/**
 * Paystack sends every event for the shared account to Baton, which owns the
 * webhook and mirrors each verified event here. whatsmynextline handles its own
 * plans and charges, and records everything else as Baton's for attribution.
 *
 * It must never forward back to Baton: that would loop, and Baton has already
 * handled the event by the time it mirrors it.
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
  let companyId = typeof metadata.companyId === "string" ? metadata.companyId : null;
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

  // Refunds and other follow-up events may carry no plan or metadata. If the
  // reference matches a payment we already recorded, it is ours.
  if (!isSales && reference) {
    const known = await db.payment.findUnique({
      where: { reference },
      select: { companyId: true },
    });
    if (known) {
      isSales = true;
      companyId = known.companyId;
    }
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
    // Baton owns the event and already processed it upstream. Record it for the
    // attribution ledger and stop.
    await db.paymentEvent.upsert({
      where: { key: dedupeKey },
      create: {
        key: dedupeKey,
        ...record,
        status: "mirrored",
        note: "Handled by Baton",
      },
      update: { status: "mirrored", note: "Handled by Baton" },
    });
    return NextResponse.json({ ok: true, mirrored: true });
  }

  // A minute pack: credit once, whichever of the callback or webhook arrives
  // first. creditTopUp is idempotent on the reference.
  if (metadata.topupMinutes && reference && companyId) {
    const pack = TOP_UPS.find((item) => item.minutes === metadata.topupMinutes);
    if (!pack || pack.price * 100 !== data.amount) {
      await db.paymentEvent.upsert({
        where: { key: dedupeKey },
        create: {
          key: dedupeKey,
          ...record,
          status: "failed",
          note: "Top-up amount does not match the pack price",
        },
        update: { status: "failed", note: "Top-up amount does not match the pack price" },
      });
      return NextResponse.json({ ok: true, mismatch: true });
    }

    await creditTopUp({
      companyId: companyId,
      reference,
      amountCents: typeof data.amount === "number" ? data.amount : 0,
      currency: typeof data.currency === "string" ? data.currency : "ZAR",
      minutes: metadata.topupMinutes,
    });

    await db.paymentEvent.upsert({
      where: { key: dedupeKey },
      create: { key: dedupeKey, ...record, status: "processed" },
      update: { status: "processed", note: null },
    });

    return NextResponse.json({ ok: true, topup: true });
  }

  if (
    eventName === "charge.success" &&
    mapped &&
    typeof data.amount === "number" &&
    data.amount !== mapped.plan.price * 100
  ) {
    await db.paymentEvent.upsert({
      where: { key: dedupeKey },
      create: {
        key: dedupeKey,
        ...record,
        status: "failed",
        note: "Amount does not match the plan price",
      },
      update: { status: "failed", note: "Amount does not match the plan price" },
    });
    return NextResponse.json({ ok: true, mismatch: true });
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
          paymentFailedAt: null,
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
      // A successful charge clears any dunning state.
      await db.company.update({
        where: { id: companyId },
        data: { paymentFailedAt: null },
      });
      return;
    }

    case "invoice.payment_failed": {
      if (!companyId) return;
      // Keep access for GRACE_DAYS; usageState blocks once the window closes.
      await db.company.update({
        where: { id: companyId },
        data: { paymentFailedAt: new Date() },
      });
      // Use Paystack's own email so the customer gets the card-update link
      // even if they never open the app.
      const company = await db.company.findUnique({
        where: { id: companyId },
        select: { paystackSubscriptionCode: true },
      });
      await sendManageEmail(company?.paystackSubscriptionCode).catch(() => false);
      return;
    }

    case "subscription.not_renew": {
      if (!companyId) return;
      // The customer cancelled but has paid to the end of the period.
      await db.company.update({
        where: { id: companyId },
        data: { cancelAtPeriodEnd: true },
      });
      return;
    }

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
