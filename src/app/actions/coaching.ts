"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/guards";
import { rollPeriod } from "@/lib/meter";
import { ensurePlaybook } from "@/lib/coaching/playbook";

/** Start a live coaching call. Free and unmetered. */
export async function startCoaching(formData: FormData): Promise<void> {
  const user = await requireUser();
  await rollPeriod(user.companyId);

  const company = await db.company.findUnique({ where: { id: user.companyId } });
  if (!company) redirect("/login");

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
