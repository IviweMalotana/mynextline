"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { destroySession, verifyPassword } from "@/lib/auth";
import { deleteWorkspaceData } from "@/lib/account";
import { requireUser } from "@/lib/guards";
import { consume } from "@/lib/rate-limit";

export type DeleteState = { error?: string } | undefined;

export async function deleteWorkspace(
  _prev: DeleteState,
  formData: FormData
): Promise<DeleteState> {
  const user = await requireUser();

  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirm") ?? "").trim().toLowerCase();

  if (confirmation !== user.email.toLowerCase()) {
    return { error: "Type your email address to confirm." };
  }
  if (!password) return { error: "Enter your password." };

  const gate = consume(`delete:${user.id}`, 5, 15 * 60 * 1000);
  if (!gate.allowed) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }

  const record = await db.user.findUnique({ where: { id: user.id } });
  if (!record?.passwordHash) return { error: "This account has no password set." };
  if (!(await verifyPassword(password, record.passwordHash))) {
    return { error: "Incorrect password." };
  }

  await deleteWorkspaceData(user.companyId);
  await destroySession();
  redirect("/deleted");
}
