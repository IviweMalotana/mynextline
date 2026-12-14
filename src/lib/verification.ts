import { db } from "./db";
import { env } from "./env";
import { createResetToken, resetTokenHash } from "./auth";
import { sendMail } from "./mail";

/** A week is long enough for a real customer and short enough to be safe. */
export const VERIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Issue a fresh confirmation link, invalidating any earlier unused one. */
export async function issueEmailVerification(
  userId: string,
  email: string,
  name?: string | null
): Promise<string> {
  const { token, hash } = createResetToken();
  await db.emailVerification.deleteMany({ where: { userId, usedAt: null } });
  await db.emailVerification.create({
    data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS) },
  });
  return `${env.APP_URL.replace(/\/$/, "")}/verify?token=${encodeURIComponent(token)}`;
}

export async function sendVerificationEmail(
  userId: string,
  email: string,
  name?: string | null
): Promise<boolean> {
  const link = await issueEmailVerification(userId, email, name);
  return sendMail({
    to: email,
    subject: "Confirm your email for whatsmynextline",
    text: [
      `Hi ${name?.split(" ")[0] ?? "there"},`,
      "",
      "Confirm this address to start your free calls:",
      "",
      link,
      "",
      "The link works once and expires in seven days.",
      "If you did not create an account, ignore this email.",
    ].join("\n"),
  });
}

/** Consume a confirmation link. Returns false for expired, used or unknown tokens. */
export async function consumeEmailVerification(token: string): Promise<boolean> {
  if (!token) return false;
  const row = await db.emailVerification.findUnique({
    where: { tokenHash: resetTokenHash(token) },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return false;

  await db.$transaction([
    db.user.update({
      where: { id: row.userId },
      data: { emailVerifiedAt: new Date() },
    }),
    db.emailVerification.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  return true;
}

/**
 * Only trials must confirm an address. A paying workspace is already a
 * verified customer from our point of view, and existing users are backfilled
 * as verified at boot.
 */
export async function trialNeedsVerification(
  userId: string,
  plan: string
): Promise<boolean> {
  if (plan !== "trial") return false;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { emailVerifiedAt: true },
  });
  return Boolean(user && !user.emailVerifiedAt);
}
