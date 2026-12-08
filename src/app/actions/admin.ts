"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isPlatformAdmin } from "@/lib/platform";
import { PLANS, type PlanId } from "@/lib/plans";
import { addMinutes } from "@/lib/meter";
import { disableSubscription, refundTransaction } from "@/lib/paystack";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || !isPlatformAdmin(user.email)) redirect("/app");
  return user;
}

export async function updateCompanyPlan(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const plan = String(formData.get("plan") ?? "");
  if (!companyId || !plan) return;

  if (plan === "paused") {
    await db.company.update({ where: { id: companyId }, data: { plan: "paused" } });
    revalidatePath("/admin");
    return;
  }

  if (!(plan in PLANS)) return;
  const chosen = PLANS[plan as PlanId];

  await db.company.update({
    where: { id: companyId },
    data: {
      plan,
      monthlyMinutes: chosen.minutes,
      // A plan change starts a fresh period so the new grant is whole.
      minutesUsed: 0,
      carryOverMinutes: 0,
      periodStartedAt: new Date(),
    },
  });
  revalidatePath("/admin");
}

export async function resetCompanyUsage(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) return;
  await db.company.update({
    where: { id: companyId },
    data: { minutesUsed: 0, periodStartedAt: new Date() },
  });
  revalidatePath("/admin");
}

/** Add support credits without touching the plan or the period. */
export async function grantCompanyMinutes(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const minutes = Number(formData.get("minutes") ?? 0);
  if (!companyId || !Number.isFinite(minutes)) return;

  const amount = Math.min(10_000, Math.max(0, Math.round(minutes)));
  if (amount === 0) return;

  await addMinutes(companyId, amount, "grant", {
    note: "Support credit from the owner portal",
  });
  revalidatePath("/admin");
}

/**
 * The 30-day guarantee: full refund of the last successful charge, then the
 * workspace is paused. Paystack does the money; this only records it.
 */
export async function refundCompanyPayment(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) return;

  const payment = await db.payment.findFirst({
    where: { companyId, status: "success" },
    orderBy: { createdAt: "desc" },
  });

  if (!payment) {
    redirect("/admin?refund=no-payment");
  }

  const ok = await refundTransaction(
    payment.reference,
    "30-day guarantee refund from the owner console"
  );

  if (!ok) {
    redirect("/admin?refund=failed");
  }

  await db.payment.update({
    where: { id: payment.id },
    data: { status: "refunded", refundedAt: new Date() },
  });
  await db.company.update({
    where: { id: companyId },
    data: { plan: "paused", cancelAtPeriodEnd: false },
  });

  revalidatePath("/admin");
  redirect("/admin?refund=ok");
}

/** Stop future charges but keep access until the paid period ends. */
export async function cancelCompanySubscription(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) return;

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { paystackSubscriptionCode: true },
  });

  if (!company?.paystackSubscriptionCode) {
    redirect("/admin?cancel=no-subscription");
  }

  const ok = await disableSubscription(company.paystackSubscriptionCode);
  if (!ok) {
    redirect("/admin?cancel=failed");
  }

  await db.company.update({
    where: { id: companyId },
    data: { cancelAtPeriodEnd: true },
  });

  revalidatePath("/admin");
  redirect("/admin?cancel=ok");
}
