"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  readSession,
  revokeSessions,
  verifyPassword,
} from "@/lib/auth";
import { DEMO, seedDemoWorkspace } from "@/lib/demo";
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

export type ActionState = { error?: string } | undefined;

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

  await sendMail({
    to: email,
    subject: "Welcome to whatsmynextline",
    text: [
      `Hi ${name.split(" ")[0]},`,
      "",
      "Your workspace is ready. Three things get the most out of the first call:",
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
