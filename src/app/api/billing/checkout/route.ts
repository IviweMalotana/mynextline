import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PAID_PLANS, planFor, type PlanId } from "@/lib/plans";
import { initializeSubscription } from "@/lib/paystack";

export const dynamic = "force-dynamic";

/** Start a Paystack subscription checkout, or fall back to the demo notice. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));

  const plan = new URL(req.url).searchParams.get("plan") as PlanId | null;
  if (!plan || !PAID_PLANS.includes(plan)) {
    return NextResponse.redirect(new URL("/app/billing", req.url));
  }

  const chosen = planFor(plan);
  const init = await initializeSubscription({
    email: user.email,
    planCode: chosen.paystackPlan,
    companyId: user.companyId,
  });

  if (!init) {
    return NextResponse.redirect(new URL("/app/billing?demo=1", req.url));
  }

  return NextResponse.redirect(init.authorizationUrl);
}
