"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/guards";
import { queueMail } from "@/lib/mail";

// Roles that can be granted through an invite. OWNER is fixed at signup.
const INVITABLE_ROLES = ["ADMIN", "MEMBER"];
const ADMIN_ROLES = ["OWNER", "ADMIN"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ActionResult = { ok: boolean; code?: string; email?: string };

async function currentRole() {
  const user = await requireUser();
  const membership = await db.membership.findUnique({
    where: {
      userId_companyId: { userId: user.id, companyId: user.companyId },
    },
    select: { role: true },
  });
  return { user, role: membership?.role ?? "MEMBER" };
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}

/** Invite a colleague to this workspace. Owners and admins only. */
export async function createInvite(input: {
  email: string;
  role: string;
}): Promise<ActionResult> {
  const { user, role: actorRole } = await currentRole();
  if (!ADMIN_ROLES.includes(actorRole)) return { ok: false, code: "forbidden" };

  const email = String(input.email ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) return { ok: false, code: "invalid_email" };
  if (!INVITABLE_ROLES.includes(input.role)) {
    return { ok: false, code: "invalid_role" };
  }

  const companyId = user.companyId;

  const existing = await db.user.findUnique({
    where: { email },
    select: { memberships: { where: { companyId }, select: { id: true } } },
  });
  if (existing?.memberships.length) {
    return { ok: false, code: "already_member", email };
  }

  const pending = await db.invite.findFirst({
    where: { companyId, email, status: "pending" },
    select: { id: true },
  });
  if (pending) return { ok: false, code: "already_invited", email };

  const token = randomBytes(24).toString("hex");

  try {
    await db.invite.create({
      data: {
        companyId,
        email,
        role: input.role,
        token,
        pendingKey: `${companyId}:${email}`,
        invitedByEmail: user.email,
      },
    });
  } catch (error) {
    // A concurrent submit lost the race on the pending key.
    if (isUniqueError(error)) {
      return { ok: false, code: "already_invited", email };
    }
    throw error;
  }

  const baseUrl = (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    ""
  ).replace(/\/$/, "");
  const link = baseUrl ? `${baseUrl}/register?invite=${token}` : "";

  queueMail({
    to: email,
    subject: `You are invited to ${user.companyName ?? "a workspace"}`,
    text: [
      `${user.name ?? user.email} invited you to join ${user.companyName ?? "their workspace"} as ${
        input.role === "ADMIN" ? "an administrator" : "a member"
      }.`,
      "",
      link ? `Accept the invite: ${link}` : "Open the app and ask for an invite link.",
      "If you were not expecting this, you can ignore this email.",
    ].join("\n"),
  });

  revalidatePath("/app/settings");
  return { ok: true, email };
}

/** Withdraw one pending invite. Its link stops working at once. */
export async function cancelInvite(id: string): Promise<ActionResult> {
  const { user, role: actorRole } = await currentRole();
  if (!ADMIN_ROLES.includes(actorRole)) return { ok: false, code: "forbidden" };

  const invite = await db.invite.findFirst({
    where: { id, companyId: user.companyId, status: "pending" },
    select: { id: true, email: true },
  });
  if (!invite) return { ok: false, code: "not_found" };

  await db.invite.update({
    where: { id: invite.id },
    data: {
      status: "revoked",
      revokedAt: new Date(),
      pendingKey: null,
      token: null,
    },
  });

  revalidatePath("/app/settings");
  return { ok: true, email: invite.email };
}
