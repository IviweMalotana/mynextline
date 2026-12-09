import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { initializeTopUp } from "@/lib/paystack";
import { CURRENCY, TOP_UPS } from "@/lib/plans";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function back(query: string): NextResponse {
  const base = env.APP_URL.replace(/\/+$/, "");
  return NextResponse.redirect(`${base}/app/billing${query}`);
}

/** Buy a one-off minute pack. Minutes are credited by the verified callback. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.APP_URL.replace(/\/+$/, "")}/login`);

  const minutes = Number(new URL(req.url).searchParams.get("pack") ?? 0);
  const pack = TOP_UPS.find((item) => item.minutes === minutes);
  if (!pack) return back("?topupFailed=1");

  const init = await initializeTopUp({
    email: user.email,
    amountCents: Math.round(pack.price * 100),
    currency: CURRENCY,
    companyId: user.companyId,
    minutes: pack.minutes,
  });

  if (!init) return back("?topupFailed=1");

  return NextResponse.redirect(init.authorizationUrl);
}
