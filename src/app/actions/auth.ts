"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  createResetToken,
  createSession,
  destroySession,
  hashPassword,
  readSession,
  resetTokenHash,
  revokeSessions,
  verifyPassword,
} from "@/lib/auth";
import { DEMO, seedDemoWorkspace } from "@/lib/demo";
import { requireUser } from "@/lib/guards";
import { issueEmailVerification, sendVerificationEmail } from "@/lib/verification";
import { sendMail } from "@/lib/mail";
import { env } from "@/lib/env";
import { consume, reset } from "@/lib/rate-limit";

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "company"
  );
}

async function uniqueSlug(base: string): Promise<string> {
  let slug = base;
  let n = 1;
  while (await db.company.findUnique({ where: { slug } })) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

async function clientIp(): Promise<string> {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || store.get("x-real-ip") || "local";
}

export type ActionState = { error?: string; ok?: boolean } | undefined;

export async function registerCompany(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const companyName = String(formData.get("companyName") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (companyName.length < 2) return { error: "Company name is too short." };
  if (!name) return { error: "Your name is required." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  if (password.length < 10) return { error: "Password must be at least 10 characters." };

  const gate = consume(`register:${await clientIp()}`, 10, 60 * 60 * 1000);
  if (!gate.allowed) {
    return { error: "Too many accounts created from here. Try again later." };
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: "An account with that email already exists. Sign in instead." };

  const slug = await uniqueSlug(slugify(companyName));
  const trialEndsAt = new Date(Date.now() + env.TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const user = await db.user.create({
    data: {
      email,
      name,
      passwordHash: await hashPassword(password),
      memberships: {
        create: {
          role: "OWNER",
          company: {
            create: {
              name: companyName,
              slug,
              plan: "trial",
              trialEndsAt,
              monthlyMinutes: env.TRIAL_MINUTES,
            },
          },
        },
      },
    },
  });

  await createSession({ userId: user.id, email: user.email });

  const verifyLink = await issueEmailVerification(user.id, email, name);

  await sendMail({
    to: email,
    subject: "Welcome to whatsmynextline",
    text: [
      `Hi ${name.split(" ")[0]},`,
      "",
      "Your workspace is ready. Confirm your email to start your free calls:",
      "",
      verifyLink,
      "",
      "Then three things get the most out of the first call:",
      "",
      "1. Upload a pricing sheet, product facts or objection notes.",
      "2. Edit the playbook so the cues sound like you.",
      "3. Start a call and watch the next line appear as the client speaks.",
      "",
      `You have ${env.TRIAL_MINUTES} free minutes and no card is needed.`,
    ].join("\n"),
  });

  redirect("/app");
}

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

export async function login(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Email and password are required." };

  const ip = await clientIp();
  const gate = consume(`login:${ip}:${email}`, 8, LOCK_MINUTES * 60 * 1000);
  if (!gate.allowed) {
    return {
      error: `Too many attempts. Try again in ${Math.ceil(gate.retryAfterSeconds / 60)} minutes.`,
    };
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user?.passwordHash) return { error: "Incorrect email or password." };

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
    return { error: `Too many attempts. Try again in ${minutes} minutes.` };
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    const failures = user.failures + 1;
    await db.user.update({
      where: { id: user.id },
      data: {
        failures,
        lockedUntil:
          failures >= MAX_FAILURES
            ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
            : null,
      },
    });
    return {
      error:
        failures >= MAX_FAILURES
          ? `Too many attempts. Try again in ${LOCK_MINUTES} minutes.`
          : "Incorrect email or password.",
    };
  }

  await db.user.update({
    where: { id: user.id },
    data: { failures: 0, lockedUntil: null },
  });
  reset(`login:${ip}:${email}`);

  await createSession({ userId: user.id, email: user.email });
  redirect("/app");
}

/** One-click demo. Seeds the demo workspace if it does not exist yet. */
export async function enterDemo(): Promise<void> {
  let user = await db.user.findUnique({ where: { email: DEMO.email } });
  if (!user) {
    await seedDemoWorkspace();
    user = await db.user.findUnique({ where: { email: DEMO.email } });
  }
  if (!user) redirect("/register?demo=unavailable");
  await createSession({ userId: user.id, email: user.email });
  redirect("/app");
}

export async function logout(): Promise<void> {
  // Bump the session version so extension tokens and other devices stop working,
  // not just the cookie on this browser.
  const session = await readSession();
  if (session) await revokeSessions(session.userId);
  else await destroySession();
  redirect("/login");
}

const RESET_TTL_MINUTES = 30;

/**
 * Email a single-use reset link. The response is identical whether or not the
 * address exists, so this cannot be used to enumerate accounts.
 */
export async function requestPasswordReset(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter the email you signed up with." };

  const ip = await clientIp();
  const gate = consume(`forgot:${ip}`, 6, 60 * 60 * 1000);
  if (!gate.allowed) {
    return { error: "Too many reset requests. Try again later." };
  }

  const user = await db.user.findUnique({ where: { email } });
  if (user?.passwordHash) {
    const { token, hash } = createResetToken();
    const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

    await db.passwordReset.deleteMany({ where: { userId: user.id, usedAt: null } });
    await db.passwordReset.create({ data: { userId: user.id, tokenHash: hash, expiresAt } });

    const base = env.APP_URL.replace(/\/$/, "");
    const link = `${base}/reset?token=${encodeURIComponent(token)}`;
    await sendMail({
      to: email,
      subject: "Reset your whatsmynextline password",
      text: [
        `Hi ${user.name?.split(" ")[0] ?? "there"},`,
        "",
        "Use the link below to choose a new password. It works once and expires in",
        `${RESET_TTL_MINUTES} minutes.`,
        "",
        link,
        "",
        "If you did not ask for this, ignore the email; your password has not changed.",
      ].join("\n"),
    });
  }

  return { ok: true };
}

/** Consume a reset link and set a new password. */
export async function resetPassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const token = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!token) return { error: "That link is missing its token. Request a new one." };
  if (password.length < 10) return { error: "Password must be at least 10 characters." };
  if (password !== confirm) return { error: "Both passwords must match." };

  const row = await db.passwordReset.findUnique({
    where: { tokenHash: resetTokenHash(token) },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) {
    return { error: "That link has expired or was already used. Request a new one." };
  }

  await db.$transaction([
    db.user.update({
      where: { id: row.userId },
      data: {
        passwordHash: await hashPassword(password),
        sessionVersion: { increment: 1 },
        failures: 0,
        lockedUntil: null,
      },
    }),
    db.passwordReset.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.passwordReset.deleteMany({ where: { userId: row.userId, usedAt: null } }),
  ]);

  await destroySession();
  redirect("/login?reset=1");
}

/** Change the password while signed in; other devices are signed out. */export async function changePassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!current) return { error: "Enter your current password." };
  if (password.length < 10) return { error: "New password must be at least 10 characters." };
  if (password !== confirm) return { error: "Both new passwords must match." };

  const gate = consume(`chpass:${user.id}`, 5, 15 * 60 * 1000);
  if (!gate.allowed) return { error: "Too many attempts. Try again in 15 minutes." };

  const record = await db.user.findUnique({ where: { id: user.id } });
  if (!record?.passwordHash) return { error: "This account has no password set." };
  if (!(await verifyPassword(current, record.passwordHash))) {
    return { error: "Current password is incorrect." };
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password), sessionVersion: { increment: 1 } },
  });
  await createSession({ userId: user.id, email: user.email });

  return { ok: true };
}

/** Send another confirmation link. Rate-limited per account. */
export async function resendVerification(): Promise<void> {
  const user = await requireUser();
  const gate = consume(`verify:${user.id}`, 3, 15 * 60 * 1000);
  if (!gate.allowed) redirect("/app/verify?slow=1");

  const record = await db.user.findUnique({
    where: { id: user.id },
    select: { emailVerifiedAt: true, name: true },
  });
  if (record?.emailVerifiedAt) redirect("/app");

  await sendVerificationEmail(user.id, user.email, record?.name);
  redirect("/app/verify?sent=1");
}
