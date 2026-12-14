"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/guards";
import { usageState } from "@/lib/billing";
import { rollPeriod } from "@/lib/meter";
import { ensurePlaybook } from "@/lib/coaching/playbook";
import { trialNeedsVerification } from "@/lib/verification";
import { trialCallState } from "@/lib/trial";

/** Start a live coaching call. Blocked when the plan has no minutes left. */
export async function startCoaching(formData: FormData): Promise<void> {
  const user = await requireUser();
  await rollPeriod(user.companyId);

  const company = await db.company.findUnique({ where: { id: user.companyId } });
  if (!company) redirect("/login");

  if (await trialNeedsVerification(user.id, company.plan)) {
    redirect("/app/verify");
  }

  const state = usageState(company);
  if (state.blocked) {
    redirect(state.paused ? "/app/billing?paused=1" : "/app/billing?limit=1");
  }

  const trial = await trialCallState(user.companyId);
  if (!trial.allowed) {
    redirect("/app/billing?trialcalls=1");
  }

  const customerName = String(formData.get("customerName") ?? "").trim() || null;
  const title =
    String(formData.get("title") ?? "").trim() ||
    `${customerName ? `${customerName} · ` : ""}Call ${new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    })}`;

  await ensurePlaybook(user.companyId);

  const session = await db.session.create({
    data: {
      companyId: user.companyId,
      title,
      customerName,
      mode: "coach",
    },
  });

  await db.company.update({
    where: { id: user.companyId },
    data: { lastActiveAt: new Date() },
  });

  redirect(`/app/coach/${session.id}`);
}

/**
 * Record which diarized speaker is the rep for this call. Cues are aimed at
 * "You" once this is set, instead of asking the model to guess who is selling.
 */
export async function setSpeakerRole(
  sessionId: string,
  role: number | null
): Promise<void> {
  const user = await requireUser();
  if (role !== null && role !== 0 && role !== 1) return;
  await db.session.updateMany({
    where: { id: sessionId, companyId: user.companyId, mode: "coach" },
    data: { speakerRole: role },
  });
}
