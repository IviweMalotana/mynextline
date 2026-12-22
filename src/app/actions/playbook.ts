"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/guards";
import {
  DEFAULT_PLAYBOOK,
  duplicateDefaultPlaybook,
} from "@/lib/coaching/playbook";

export type PlaybookState = { error?: string; saved?: boolean } | undefined;

export async function savePlaybook(
  _prev: PlaybookState,
  formData: FormData
): Promise<PlaybookState> {
  const user = await requireUser();
  const content = String(formData.get("content") ?? "").trim();
  if (content.length < 40) return { error: "The playbook is too short to coach from." };

  await db.playbook.upsert({
    where: { companyId: user.companyId },
    create: { companyId: user.companyId, content: content.slice(0, 30000) },
    update: { content: content.slice(0, 30000) },
  });

  revalidatePath("/app/playbook");
  return { saved: true };
}

export async function resetPlaybook(): Promise<void> {
  const user = await requireUser();
  await db.playbook.upsert({
    where: { companyId: user.companyId },
    create: { companyId: user.companyId, content: DEFAULT_PLAYBOOK },
    update: { content: DEFAULT_PLAYBOOK },
  });
  revalidatePath("/app/playbook");
}

export async function duplicatePlaybook(): Promise<void> {
  const user = await requireUser();
  const copy = await duplicateDefaultPlaybook(user.id, user.companyId);
  if (!copy) {
    redirect("/app/settings?copyError=1");
  }
  redirect(`/app/settings?copied=${encodeURIComponent(copy.name)}`);
}
