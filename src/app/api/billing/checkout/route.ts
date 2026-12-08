import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PAID_PLANS, planFor, type PlanId } from "@/lib/plans";
import { initializeSubscription } from "@/lib/paystack";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function back(query: string): NextResponse {
  const base = env.APP_URL.replace(/\/+$/, "");
  return NextResponse.redirect(`${base}/app/billing${query}`);
}

/** Start a Paystack subscription checkout, or fall back to the demo notice. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.APP_URL.replace(/\/+$/, "")}/login`);

  const url = new URL(req.url);
  const plan = url.searchParams.get("plan") as PlanId | null;
  const interval = url.searchParams.get("interval") === "year" ? "year" : "month";

  if (!plan || !PAID_PLANS.includes(plan)) return back("");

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
