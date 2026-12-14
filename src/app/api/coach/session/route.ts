import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { ensurePlaybook } from "@/lib/coaching/playbook";
import { trialCallState } from "@/lib/trial";
import { trialNeedsVerification } from "@/lib/verification";
import { corsHeaders, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * Start a coached call from the Chrome extension. The web app uses the
 * startCoaching server action; this is the same check and session creation for
 * a client that only has a bearer token.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const company = await db.company.findUnique({
    where: { id: user.companyId },
  });
  if (!company) {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: cors });
  }

  const usage = usageState(company);
  if (usage.blocked) {
    return NextResponse.json(
      {
        error: "plan_limit",
        message: usage.paused
          ? "This workspace is paused."
          : usage.trialExpired
            ? "The free trial has ended."
            : "No coaching minutes remain on this plan.",
      },
      { status: 402, headers: cors }
    );
  }

  const trial = await trialCallState(user.companyId);
  if (!trial.allowed) {
    return NextResponse.json(
      {
        error: "trial_call_limit",
        message: `The free trial includes ${trial.limit} calls. Upgrade to keep coaching.`,
      },
      { status: 402, headers: cors }
    );
  }

  if (await trialNeedsVerification(user.id, company.plan)) {
    return NextResponse.json(
      {
        error: "email_verification_required",
        message: "Confirm your email address before starting trial calls.",
      },
      { status: 403, headers: cors }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    customerName?: string;
  };

  const customerName =
    typeof body.customerName === "string"
      ? body.customerName.trim().slice(0, 120) || null
      : null;
  const title =
    (typeof body.title === "string" ? body.title.trim().slice(0, 120) : "") ||
    `Browser call ${new Date().toLocaleDateString("en-GB")}`;

  await ensurePlaybook(user.companyId);

  const session = await db.session.create({
    data: {
      companyId: user.companyId,
      title,
      customerName,
      mode: "coach",
    },
  });

  return NextResponse.json(
    { id: session.id, title: session.title },
    { headers: cors }
  );
}
