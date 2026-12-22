"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/guards";
import { DEFAULT_PLAYBOOK, DEFAULT_PLAYBOOK_NAME, duplicateDefaultPlaybook as duplicateDefaultPlaybookRecord, ensurePlaybook } from "@/lib/coaching/playbook";

export type PlaybookState = { error?: string; saved?: boolean } | undefined;

async function assertCanCreatePlaybooks(userId: string, companyId: string) {
  const membership = await db.membership.findFirst({
    where: { userId, companyId },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new Error("You do not have permission to create playbooks.");
  }
}

export async function savePlaybook(
  _prev: PlaybookState,
  formData: FormData
): Promise<PlaybookState> {
  const user = await requireUser();
  const content = String(formData.get("content") ?? "").trim();
  if (content.length < 40) return { error: "The playbook is too short to coach from." };

  const trimmed = content.slice(0, 30000);
  const playbookId = String(formData.get("playbookId") ?? "").trim();

  if (playbookId) {
    const existing = await db.playbook.findFirst({
      where: { id: playbookId, companyId: user.companyId },
    });
    if (!existing) return { error: "That playbook could not be found." };

    await db.playbook.update({
      where: { id: existing.id },
      data: { content: trimmed },
    });
  } else {
    const defaultPlaybook = await db.playbook.findFirst({
      where: { companyId: user.companyId, isDefault: true },
    });

    if (defaultPlaybook) {
      await db.playbook.update({
        where: { id: defaultPlaybook.id },
        data: { content: trimmed },
      });
    } else {
      await db.playbook.create({
        data: {
          companyId: user.companyId,
          name: DEFAULT_PLAYBOOK_NAME,
          content: trimmed,
          isDefault: true,
        },
      });
    }
  }

  revalidatePath("/app/playbook");
  return { saved: true };
}

export async function resetPlaybook(): Promise<void> {
  const user = await requireUser();

  const defaultPlaybook = await db.playbook.findFirst({
    where: { companyId: user.companyId, isDefault: true },
  });

  if (defaultPlaybook) {
    await db.playbook.update({
      where: { id: defaultPlaybook.id },
      data: { content: DEFAULT_PLAYBOOK },
    });
  } else {
    await db.playbook.create({
      data: {
        companyId: user.companyId,
        name: DEFAULT_PLAYBOOK_NAME,
        content: DEFAULT_PLAYBOOK,
        isDefault: true,
      },
    });
  }

  revalidatePath("/app/playbook");
  revalidatePath("/app/settings");
}

export async function duplicateDefaultPlaybook(): Promise<void> {
  const user = await requireUser();
  await assertCanCreatePlaybooks(user.id, user.companyId);
  await ensurePlaybook(user.companyId);

  const copy = await duplicateDefaultPlaybookRecord(user.companyId);

  revalidatePath("/app/settings");
  revalidatePath("/app/playbook");
  redirect(`/app/playbook?id=${encodeURIComponent(copy.id)}&created=1`);
}
