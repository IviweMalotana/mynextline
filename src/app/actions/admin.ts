"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isPlatformAdmin } from "@/lib/platform";
import { PLANS, type PlanId } from "@/lib/plans";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || !isPlatformAdmin(user.email)) redirect("/app");
  return user;
}

export async function updateCompanyPlan(formData: FormData): Promise<void> {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const plan = String(formData.get("plan") ?? "") as PlanId;
  if (!companyId || !(plan in PLANS)) return;

  await db.company.update({
    where: { id: companyId },
    data: { plan, monthlyMinutes: PLANS[plan].minutes },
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
