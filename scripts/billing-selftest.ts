/**
 * Billing self-test: drives the real webhook handler with signed Paystack
 * payloads and asserts the database state.
 *
 * Usage (from the repo root):
 *   DATABASE_URL="file:./billing-selftest.db" npx prisma db push --skip-generate --accept-data-loss
 *   DATABASE_URL="file:./billing-selftest.db" npx tsx scripts/billing-selftest.ts
 *
 * It uses PAYSTACK_SECRET_KEY="sk_test_selftest" and a test plan code, so it
 * must never run against production data.
 */

import crypto from "node:crypto";

process.env.PAYSTACK_SECRET_KEY = "sk_test_selftest";
process.env.PAYSTACK_PLAN_CLOSER = "PLN_test_closer";
process.env.PAYSTACK_PLAN_CLOSER_PRO = "PLN_test_pro";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? "file:./billing-selftest.db";

const SECRET = "sk_test_selftest";
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function sign(body: string): string {
  return crypto.createHmac("sha512", SECRET).update(body).digest("hex");
}

async function main() {
  // Import after the environment is in place: env.ts and db read it at load.
  const { POST } = await import("../src/app/api/paystack/webhook/route");
  const { db } = await import("../src/lib/db");
  const { usageState } = await import("../src/lib/billing");

  const post = (event: unknown) => {
    const body = JSON.stringify(event);
    return POST(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-paystack-signature": sign(body),
        },
        body,
      })
    );
  };

  const company = await db.company.create({
    data: {
      name: "Self Test",
      slug: `self-test-${Date.now()}`,
      plan: "trial",
      monthlyMinutes: 60,
    },
  });

  const fire = async (name: string, event: unknown) => {
    const res = await post(event);
    check(`${name} returns 2xx`, res.status >= 200 && res.status < 300, `${res.status}`);
    return res;
  };

  console.log("\nSubscription lifecycle");

  await fire("subscription.create", {
    event: "subscription.create",
    data: {
      id: 1001,
      subscription_code: "SUB_selftest",
      email_token: "tok_selftest",
      customer: { customer_code: "CUS_selftest" },
      plan: { plan_code: "PLN_test_closer" },
      metadata: { companyId: company.id },
    },
  });

  let row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("plan granted", row.plan === "closer", row.plan);
  check("subscription stored", row.paystackSubscriptionCode === "SUB_selftest");
  check("email token stored", row.paystackEmailToken === "tok_selftest");

  await fire("charge.success", {
    event: "charge.success",
    data: {
      id: 1002,
      reference: "ref_selftest_1",
      amount: 59900,
      currency: "ZAR",
      plan: { plan_code: "PLN_test_closer" },
      customer: { customer_code: "CUS_selftest" },
      metadata: { companyId: company.id },
    },
  });

  const payment = await db.payment.findUnique({
    where: { reference: "ref_selftest_1" },
  });
  check("payment recorded", Boolean(payment));
  check("payment amount", payment?.amountCents === 59900);

  console.log("\nDunning");

  await fire("invoice.payment_failed", {
    event: "invoice.payment_failed",
    data: {
      id: 1003,
      subscription_code: "SUB_selftest",
      customer: { customer_code: "CUS_selftest" },
      metadata: { companyId: company.id },
    },
  });

  row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("failure recorded", Boolean(row.paymentFailedAt));
  check("still inside grace", usageState(row).pastDue === true);
  check("grace does not block", usageState(row).blocked === false);

  await db.company.update({
    where: { id: company.id },
    data: { paymentFailedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000) },
  });
  row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("expired grace blocks", usageState(row).blocked === true);

  await fire("charge.success (recovery)", {
    event: "charge.success",
    data: {
      id: 1004,
      reference: "ref_selftest_2",
      amount: 59900,
      currency: "ZAR",
      plan: { plan_code: "PLN_test_closer" },
      metadata: { companyId: company.id },
    },
  });
  row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("successful charge clears failure", row.paymentFailedAt === null);
  check("access restored", usageState(row).blocked === false);

  console.log("\nTop-ups");

  const topup = {
    event: "charge.success",
    data: {
      id: 1005,
      reference: "ref_selftest_topup",
      amount: 17900,
      currency: "ZAR",
      metadata: { companyId: company.id, topupMinutes: 200, kind: "topup" },
    },
  };
  await fire("top-up charge", topup);
  await fire("top-up charge (duplicate)", topup);

  row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("minutes credited once", row.bonusMinutes === 200, String(row.bonusMinutes));
  const topupPayments = await db.payment.count({
    where: { reference: "ref_selftest_topup" },
  });
  check("one top-up payment row", topupPayments === 1, String(topupPayments));

  console.log("\nRefunds and cancellation");

  await fire("refund.processed", {
    event: "refund.processed",
    data: { id: 1006, reference: "ref_selftest_1" },
  });
  const refunded = await db.payment.findUnique({
    where: { reference: "ref_selftest_1" },
  });
  check("payment marked refunded", refunded?.status === "refunded");

  await fire("subscription.disable", {
    event: "subscription.disable",
    data: {
      id: 1007,
      subscription_code: "SUB_selftest",
      metadata: { companyId: company.id },
    },
  });
  row = await db.company.findUniqueOrThrow({ where: { id: company.id } });
  check("cancelled workspace paused", row.plan === "paused");
  check("paused blocks", usageState(row).blocked === true);

  console.log("\nAttribution");

  await fire("other product charge", {
    event: "charge.success",
    data: {
      id: 1008,
      reference: "ref_selftest_other",
      amount: 25000,
      currency: "ZAR",
      plan: { plan_code: "PLN_other_product" },
      customer: { customer_code: "CUS_other" },
    },
  });
  const mirrored = await db.paymentEvent.findFirst({
    where: { reference: "ref_selftest_other" },
  });
  check("other product mirrored", mirrored?.product === "baton", mirrored?.product);
  check("other product not charged here", mirrored?.status === "mirrored");

  const otherPayment = await db.payment.count({
    where: { reference: "ref_selftest_other" },
  });
  check("no Sales payment for other product", otherPayment === 0);

  console.log("\nBad signature");

  const bad = await POST(
    new Request("http://localhost/api/paystack/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-paystack-signature": "nope" },
      body: "{}",
    })
  );
  check("bad signature rejected", bad.status === 401, String(bad.status));

  await db.company.delete({ where: { id: company.id } });
  await db.paymentEvent.deleteMany({});
  await db.adminAudit.deleteMany({});
  await db.$disconnect();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
