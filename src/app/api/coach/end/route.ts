import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { corsHeaders, preflight } from "@/lib/http";
import { addCoachedSeconds, endCall, rollPeriod } from "@/lib/meter";
import { usageState } from "@/lib/billing";
import { generateRecap } from "@/lib/coaching/recap";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * Close a coaching call.
 *
 * The audio route already charged the seconds that actually streamed, so this
 * only marks the session finished and reports the balance. The client-reported
 * duration is used as a fallback for clients that do not pass a sessionId to
 * the audio route; it can never over-charge, and it is capped.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const body = (await req.json().catch(() => null)) as
    | { sessionId?: string; seconds?: number }
    | null;
  if (!body?.sessionId) {
    return NextResponse.json(
      { error: "sessionId is required" },
      { status: 400, headers: cors }
    );
  }

  const session = await db.session.findFirst({
    where: { id: body.sessionId, companyId: user.companyId },
  });
  if (!session) {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: cors });
  }

  endCall(user.companyId, body.sessionId);
  await rollPeriod(user.companyId);

  if (session.endedAt) {
    const company = await db.company.findUnique({
      where: { id: user.companyId },
      select: {
        plan: true,
        trialEndsAt: true,
        monthlyMinutes: true,
        bonusMinutes: true,
        carryOverMinutes: true,
        minutesUsed: true,
        paymentFailedAt: true,
      },
    });
    return NextResponse.json(
      {
        ok: true,
        alreadyEnded: true,
        seconds: session.durationSeconds,
        remaining: company ? usageState(company).remaining : null,
      },
      { headers: cors }
    );
  }

  const clientSeconds = Math.min(4 * 60 * 60, Math.max(0, Math.round(body.seconds ?? 0)));
  let seconds = session.durationSeconds;

  if (seconds <= 0 && clientSeconds > 0) {
    const charged = await addCoachedSeconds(user.companyId, clientSeconds);
    seconds = charged.minutes * 60;
  }

  await db.session.update({
    where: { id: session.id },
    data: { endedAt: new Date(), durationSeconds: seconds },
  });

  // A recap is worth waiting a few seconds for, but never worth blocking the
  // hang-up on. Generation continues in the background if it runs long.
  await Promise.race([
    generateRecap(session.id, user.companyId).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 8_000)),
  ]);

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: {
      plan: true,
      trialEndsAt: true,
      monthlyMinutes: true,
      bonusMinutes: true,
      carryOverMinutes: true,
      minutesUsed: true,
      paymentFailedAt: true,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      seconds,
      minutes: Math.ceil(seconds / 60),
      remaining: company ? usageState(company).remaining : null,
    },
    { headers: cors }
  );
}
