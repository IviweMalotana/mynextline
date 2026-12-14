"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/auth";
import { isPlatformAdmin } from "@/lib/platform";
import { PLANS, type PlanId } from "@/lib/plans";
import { addMinutes } from "@/lib/meter";
import { disableSubscription, refundTransaction } from "@/lib/paystack";
import { sendMailWithError } from "@/lib/mail";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || !isPlatformAdmin(user.email)) redirect("/app");
  return user;
}

async function audit(
  actorEmail: string,
  action: string,
  companyId: string | null,
  detail: string
): Promise<void> {
  await db.adminAudit.create({
    data: { actorEmail, action, companyId, detail },
  });
}

/** Money-moving actions need the admin's password again, not just a session. */
async function confirmWithPassword(
  actorId: string,
  formData: FormData
): Promise<boolean> {
  const password = String(formData.get("confirmPassword") ?? "");
  if (!password) return false;

  const user = await db.user.findUnique({
    where: { id: actorId },
    select: { passwordHash: true },
  });
  if (!user?.passwordHash) return false;

  return verifyPassword(password, user.passwordHash);
}

export async function updateCompanyPlan(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const plan = String(formData.get("plan") ?? "");
  if (!companyId || !plan) return;

  if (plan === "paused") {
    await db.company.update({ where: { id: companyId }, data: { plan: "paused" } });
    await audit(actor.email, "plan", companyId, "Paused the workspace");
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
  await audit(actor.email, "plan", companyId, `Set plan to ${chosen.name}`);
  revalidatePath("/admin");
}

export async function resetCompanyUsage(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) return;
  await db.company.update({
    where: { id: companyId },
    data: { minutesUsed: 0, periodStartedAt: new Date() },
  });
  await audit(actor.email, "reset", companyId, "Reset the usage period");
  revalidatePath("/admin");
}

/** Add support credits without touching the plan or the period. */
export async function grantCompanyMinutes(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const minutes = Number(formData.get("minutes") ?? 0);
  if (!companyId || !Number.isFinite(minutes)) return;

  const amount = Math.min(10_000, Math.max(0, Math.round(minutes)));
  if (amount === 0) return;

  if (!(await confirmWithPassword(actor.id, formData))) {
    redirect("/admin?confirm=failed");
  }

  await addMinutes(companyId, amount, "grant", {
    note: "Support credit from the owner portal",
  });
  await audit(actor.email, "grant", companyId, `Granted ${amount} minutes`);
  revalidatePath("/admin");
}

/** Send one email to the signed-in admin, to prove SMTP works in production. */
export async function sendTestEmail(): Promise<void> {
  const actor = await requireAdmin();

  const result = await sendMailWithError({
    to: actor.email,
    subject: "whatsmynextline email test",
    text: [
      "This is a test from the owner console.",
      "",
      "If it arrived, transactional email is connected for this deployment.",
    ].join("\n"),
  });

  await audit(
    actor.email,
    "email",
    null,
    result.ok
      ? "Sent a test email"
      : `Test email failed: ${result.error ?? "unknown error"}`
  );

  redirect(result.ok ? "/admin?mail=ok" : "/admin?mail=failed");
}

/**
 * The 30-day guarantee: full refund of the last successful charge, then the
 * workspace is paused. Paystack does the money; this only records it.
 */
export async function refundCompanyPayment(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) return;

  if (!(await confirmWithPassword(actor.id, formData))) {
    redirect("/admin?confirm=failed");
  }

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
    await audit(actor.email, "refund", companyId, `Refund failed for ${payment.reference}`);
    redirect("/admin?refund=failed");
  }

  await db.payment.update({
    where: { id: payment.id },
    data: { status: "refunded", refundedAt: new Date() },
  });

  const isTopUp = payment.interval === "once" || payment.plan === null;

  if (!isTopUp) {
    await db.company.update({
      where: { id: companyId },
      data: { plan: "paused", cancelAtPeriodEnd: false },
    });
  }

  await audit(
    actor.email,
    "refund",
    companyId,
    isTopUp
      ? `Refunded top-up ${payment.reference} (${payment.amountCents / 100} ${payment.currency}); credited minutes were left in place`
      : `Refunded ${payment.reference} (${payment.amountCents / 100} ${payment.currency}) and paused the workspace`
  );

  revalidatePath("/admin");
  redirect(isTopUp ? "/admin?refund=topup" : "/admin?refund=ok");
}

/** Stop future charges but keep access until the paid period ends. */
export async function cancelCompanySubscription(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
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
    await audit(actor.email, "cancel", companyId, "Paystack refused the cancellation");
    redirect("/admin?cancel=failed");
  }

  await db.company.update({
    where: { id: companyId },
    data: { cancelAtPeriodEnd: true },
  });
  await audit(
    actor.email,
    "cancel",
    companyId,
    `Cancelled ${company.paystackSubscriptionCode} at period end`
  );

  revalidatePath("/admin");
  redirect("/admin?cancel=ok");
}
