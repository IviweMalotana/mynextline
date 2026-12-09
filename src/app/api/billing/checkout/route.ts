import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PAID_PLANS, normalizePlanId, planFor, type PlanId } from "@/lib/plans";
import { disableSubscription, initializeSubscription } from "@/lib/paystack";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function back(query: string): NextResponse {
  const base = env.APP_URL.replace(/\/+$/, "");
  return NextResponse.redirect(`${base}/app/billing${query}`);
}

/**
 * Start a Paystack subscription checkout.
 *
 * A workspace can only hold one subscription. Changing plan requires an
 * explicit confirmation (`switch=1`), which disables the current subscription
 * before the new one is created — otherwise Paystack would bill both.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.APP_URL.replace(/\/+$/, "")}/login`);

  const url = new URL(req.url);
  const plan = url.searchParams.get("plan") as PlanId | null;
  const interval = url.searchParams.get("interval") === "year" ? "year" : "month";
  const confirmedSwitch = url.searchParams.get("switch") === "1";

  if (!plan || !PAID_PLANS.includes(plan)) return back("");

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: {
      plan: true,
      paystackSubscriptionCode: true,
      cancelAtPeriodEnd: true,
      billingInterval: true,
    },
  });

  const current = normalizePlanId(company?.plan);
  const subscribed = Boolean(company?.paystackSubscriptionCode);
  const sameInterval = (company?.billingInterval ?? "month") === interval;

  if (subscribed && current === plan && sameInterval && !company?.cancelAtPeriodEnd) {
    return back("?samePlan=1");
  }

  // Changing an existing subscription needs a confirmation step first.
  if (subscribed && !confirmedSwitch) {
    return back(`?switch=${plan}&interval=${interval}`);
  }

  if (subscribed && confirmedSwitch) {
    const stopped = await disableSubscription(company?.paystackSubscriptionCode);
    if (!stopped) return back("?cancelFailed=1");
  }

  const chosen = planFor(plan);
  const planCode = interval === "year" ? chosen.paystackPlanYear : chosen.paystackPlan;

  const init = await initializeSubscription({
    email: user.email,
    planCode,
    companyId: user.companyId,
  });

  if (!init) return back("?demo=1");

  return NextResponse.redirect(init.authorizationUrl);
}
