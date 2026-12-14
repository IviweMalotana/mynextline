import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createSession } from "@/lib/auth";
import { verifySsoTicket } from "@/lib/sso";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function safeNext(raw: string | null): string {
  const value = String(raw ?? "");
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/app";
  }
  return value;
}

/**
 * whatsmynextline's side of the console single sign-on.
 *
 * Verifies the short-lived ticket, finds or provisions the owner, attaches
 * them to a workspace, opens a normal Sales session and sends them in.
 */
async function ownerCompany() {
  const configured = process.env.CONSOLE_SSO_COMPANY_SLUG?.trim();
  if (configured) {
    const company = await db.company.findUnique({ where: { slug: configured } });
    if (company) return company;
  }
  const oldest = await db.company.findFirst({ orderBy: { createdAt: "asc" } });
  if (oldest) return oldest;
  return db.company.create({ data: { name: "Platform", slug: "platform" } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ticket = verifySsoTicket({
    secret: env.CONSOLE_SSO_SECRET,
    ticket: url.searchParams.get("ticket"),
    product: "sales",
  });
  if (!ticket) {
    return NextResponse.json({ error: "invalid or expired ticket" }, { status: 401 });
  }

  // A ticket is single-use. Store a hash so a captured URL cannot be replayed.
  const rawTicket = url.searchParams.get("ticket") ?? "";
  const redemptionKey = createHash("sha256").update(rawTicket).digest("hex");
  try {
    await db.ssoRedemption.create({ data: { key: redemptionKey } });
  } catch {
    return NextResponse.json({ error: "ticket already used" }, { status: 401 });
  }

  const company = await ownerCompany();

  let user = await db.user.findUnique({ where: { email: ticket.email } });
  if (!user) {
    user = await db.user.create({
      data: { email: ticket.email, name: ticket.name ?? null },
    });
  }

  const membership = await db.membership.findFirst({
    where: { userId: user.id, companyId: company.id },
  });
  if (membership) {
    if (membership.role !== "OWNER") {
      await db.membership.update({
        where: { id: membership.id },
        data: { role: "OWNER" },
      });
    }
  } else {
    await db.membership.create({
      data: { userId: user.id, companyId: company.id, role: "OWNER" },
    });
  }

  await db.membership.deleteMany({
    where: { userId: user.id, companyId: { not: company.id } },
  });

  await createSession({ userId: user.id, email: user.email });
  redirect(safeNext(url.searchParams.get("next")));
}
