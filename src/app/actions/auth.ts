"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { DEMO, seedDemoWorkspace } from "@/lib/demo";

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
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: "An account with that email already exists. Sign in instead." };

  const slug = await uniqueSlug(slugify(companyName));
  const user = await db.user.create({
    data: {
      email,
      name,
      passwordHash: await hashPassword(password),
      memberships: {
        create: {
          role: "OWNER",
          company: { create: { name: companyName, slug } },
        },
      },
    },
  });

  await createSession({ userId: user.id, email: user.email });
  redirect("/app");
}

export async function login(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Email and password are required." };

  const user = await db.user.findUnique({ where: { email } });
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Incorrect email or password." };
  }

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
  destroySession();
  redirect("/login");
}
