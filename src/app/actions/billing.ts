"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { disableSubscription } from "@/lib/paystack";

/**
 * Stop future charges. Access continues until the paid period ends; the wallet
 * pauses itself on the next roll (`rollPeriod` in src/lib/meter.ts).
 */
export async function cancelSubscription(): Promise<void> {
  const user = await requireUser();

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: {
      plan: true,
      paystackSubscriptionCode: true,
      cancelAtPeriodEnd: true,
    },
  });
  if (!company || company.cancelAtPeriodEnd) return;

  if (company.paystackSubscriptionCode) {
    const ok = await disableSubscription(company.paystackSubscriptionCode);
    if (!ok) redirect("/app/billing?cancelFailed=1");
  }

  await db.company.update({
    where: { id: user.companyId },
    data: { cancelAtPeriodEnd: true },
  });

  revalidatePath("/app/billing");
}
