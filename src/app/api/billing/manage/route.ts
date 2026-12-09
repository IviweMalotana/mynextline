import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscriptionManageLink } from "@/lib/paystack";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function back(query: string): NextResponse {
  const base = env.APP_URL.replace(/\/+$/, "");
  return NextResponse.redirect(`${base}/app/billing${query}`);
}

/** Send the customer to Paystack's hosted page to update their card. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.APP_URL.replace(/\/+$/, "")}/login`);

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: { paystackSubscriptionCode: true },
  });

  const link = await subscriptionManageLink(company?.paystackSubscriptionCode);
  if (!link) return back("?manageFailed=1");

  return NextResponse.redirect(link);
}
