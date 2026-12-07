import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env, features } from "@/lib/env";
import { PLANS, PAID_PLANS, type PlanId } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Aggregate metrics for the platform console only.
 *
 * Server-to-server: shared bearer secret plus an HMAC over `timestamp.path`.
 * No customer names, emails, transcripts or provider payloads leave this route.
 */

const MAX_SKEW_SECONDS = 300;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function authorized(request: Request): boolean {
  const secret = env.CONSOLE_METRICS_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  if (!safeEqual(header.slice("Bearer ".length), secret)) return false;

  const timestamp = Number(request.headers.get("x-console-timestamp"));
  const signature = request.headers.get("x-console-signature") ?? "";
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > MAX_SKEW_SECONDS) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${new URL(request.url).pathname}`)
    .digest("hex");
  return safeEqual(expected, signature);
}

function monthStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function GET(request: Request) {
  if (!env.CONSOLE_METRICS_SECRET) {
    return NextResponse.json({ error: "metrics not configured" }, { status: 503 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const sinceMonth = monthStart();
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  try {
    const [
      byPlan,
      members,
      documents,
      sessions30,
      sessionMinutes,
      activeCompanies,
      usageMonth,
      usageLifetime,
    ] = await Promise.all([
      db.company.groupBy({ by: ["plan"], _count: { _all: true } }),
      db.membership.count(),
      db.document.count(),
      db.session.count({ where: { createdAt: { gte: since30 } } }),
      db.session.aggregate({
        where: { createdAt: { gte: since30 } },
        _sum: { durationSeconds: true },
      }),
      db.usageEvent.groupBy({
        by: ["companyId"],
        where: { createdAt: { gte: since30 } },
      }),
      db.usageEvent.aggregate({
        where: { createdAt: { gte: sinceMonth } },
        _sum: { costUsd: true, tokensIn: true, tokensOut: true, seconds: true },
        _count: { _all: true },
      }),
      db.usageEvent.aggregate({
        _sum: { costUsd: true },
      }),
    ]);

    const counts = new Map(byPlan.map((row) => [row.plan, row._count._all]));
    const paidCount = PAID_PLANS.reduce(
      (sum, plan) => sum + (counts.get(plan) ?? 0),
      0
    );
    const mrrUsd = PAID_PLANS.reduce(
      (sum, plan) => sum + (counts.get(plan) ?? 0) * PLANS[plan as PlanId].priceUsd,
      0
    );

    return NextResponse.json(
      {
        product: "sales",
        version: 1,
        generatedAt: new Date().toISOString(),
        revenue: {
          currency: "USD",
          mrr: mrrUsd,
          arr: mrrUsd * 12,
          activeSubscriptions: paidCount,
          pastDue: 0,
          trialing: counts.get("trial") ?? 0,
          churned30d: null,
        },
        cost: {
          monthToDateUsd: usageMonth._sum.costUsd ?? 0,
          lifetimeUsd: usageLifetime._sum.costUsd ?? 0,
          calls: usageMonth._count._all,
          tokensIn: usageMonth._sum.tokensIn ?? 0,
          tokensOut: usageMonth._sum.tokensOut ?? 0,
        },
        usage: {
          workspaces: [...counts.values()].reduce((sum, value) => sum + value, 0),
          activeWorkspaces: activeCompanies.length,
          members,
          documents,
          sessions30d: sessions30,
          minutes30d: Math.round((sessionMinutes._sum.durationSeconds ?? 0) / 60),
        },
        pipeline: {},
        health: {
          ok: features.ai,
          checks: {
            database: true,
            aiProvider: features.ai,
            transcribe: features.deepgram,
            billing: features.paystack,
          },
        },
        links: {
          app: env.APP_URL,
          admin: `${env.APP_URL.replace(/\/$/, "")}/admin`,
        },
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "metrics failed" },
      { status: 500 }
    );
  }
}
