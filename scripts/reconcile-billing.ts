/**
 * Billing reconciliation: compares Paystack against the database and reports
 * anything that disagrees.
 *
 * Usage, with the production database and a live secret key:
 *   DATABASE_URL="..." PAYSTACK_SECRET_KEY="sk_live_..." npx tsx scripts/reconcile-billing.ts
 *
 * Read-only. Exit code 1 means it found a problem.
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const KEY = process.env.PAYSTACK_SECRET_KEY ?? "";
const API = "https://api.paystack.co";

interface PaystackSubscription {
  subscription_code: string;
  status: string;
  customer?: { customer_code?: string; email?: string };
  plan?: { plan_code?: string };
}

interface PaystackTransaction {
  reference: string;
  amount: number;
  currency: string;
  status: string;
  paid_at?: string;
}

async function api<T>(path: string): Promise<{ data: T[]; pages: number }> {
  const res = await fetch(`${API}${path}`, {
    headers: { authorization: `Bearer ${KEY}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Paystack ${path} -> ${res.status} ${await res.text()}`);
  }
  const body = (await res.json()) as {
    data?: T[];
    meta?: { pageCount?: number };
  };
  return { data: body.data ?? [], pages: body.meta?.pageCount ?? 1 };
}

async function allPages<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let page = 1;
  for (;;) {
    const { data, pages } = await api<T>(`${path}${path.includes("?") ? "&" : "?"}perPage=100&page=${page}`);
    out.push(...data);
    if (page >= pages || data.length === 0) break;
    page += 1;
  }
  return out;
}

async function main() {
  if (!KEY) {
    console.error("PAYSTACK_SECRET_KEY is required.");
    process.exit(1);
  }

  const issues: string[] = [];

  console.log("Fetching Paystack subscriptions…");
  const subscriptions = await allPages<PaystackSubscription>("/subscription");
  const byCode = new Map(subscriptions.map((s) => [s.subscription_code, s]));

  const companies = await db.company.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      plan: true,
      paystackSubscriptionCode: true,
      paymentFailedAt: true,
    },
  });

  for (const company of companies) {
    const paid = !["trial", "paused"].includes(company.plan);
    const code = company.paystackSubscriptionCode;

    if (paid && !code) {
      issues.push(
        `${company.name} is on ${company.plan} but has no Paystack subscription code`
      );
      continue;
    }

    if (code) {
      const remote = byCode.get(code);
      if (!remote) {
        issues.push(
          `${company.name} references ${code}, which Paystack does not list`
        );
      } else if (remote.status !== "active" && paid) {
        issues.push(
          `${company.name} is paid here but the Paystack subscription is ${remote.status}`
        );
      }
    }
  }

  const dbCodes = new Set(
    companies.map((c) => c.paystackSubscriptionCode).filter(Boolean)
  );
  for (const sub of subscriptions) {
    if (sub.status !== "active") continue;
    if (!dbCodes.has(sub.subscription_code)) {
      issues.push(
        `Paystack subscription ${sub.subscription_code} (${sub.customer?.email ?? "unknown"}) has no workspace here`
      );
    }
  }

  console.log("Fetching recent successful charges…");
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const charges = await allPages<PaystackTransaction>(
    `/transaction?status=success&from=${encodeURIComponent(since)}`
  );

  const references = charges.map((c) => c.reference).filter(Boolean);
  const known = await db.payment.findMany({
    where: { reference: { in: references } },
    select: { reference: true },
  });
  const knownRefs = new Set(known.map((p) => p.reference));

  for (const charge of charges) {
    if (charge.reference && !knownRefs.has(charge.reference)) {
      issues.push(
        `Charge ${charge.reference} (${charge.amount / 100} ${charge.currency}) has no Payment row`
      );
    }
  }

  console.log("");
  console.log(`Workspaces: ${companies.length}`);
  console.log(`Paystack subscriptions: ${subscriptions.length}`);
  console.log(`Successful charges in the last 14 days: ${charges.length}`);

  if (issues.length === 0) {
    console.log("\nNo discrepancies.");
  } else {
    console.log(`\n${issues.length} discrepancy(ies):`);
    for (const issue of issues) console.log(`  - ${issue}`);
    process.exitCode = 1;
  }

  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
