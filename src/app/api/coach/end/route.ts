import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addCoachedSeconds } from "@/lib/usage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Close a coaching call and bill the coached time to the workspace. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as
    | { sessionId?: string; seconds?: number }
    | null;
  if (!body?.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const session = await db.session.findFirst({
    where: { id: body.sessionId, companyId: user.companyId },
  });
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (session.endedAt) {
    return NextResponse.json({ ok: true, alreadyEnded: true, seconds: session.durationSeconds });
  }

  const seconds = Math.min(4 * 60 * 60, Math.max(1, Math.round(body.seconds ?? 0)));

  await db.session.update({
    where: { id: session.id },
    data: { endedAt: new Date(), durationSeconds: seconds },
  });
  await addCoachedSeconds(user.companyId, seconds);

  return NextResponse.json({ ok: true, seconds, minutes: Math.ceil(seconds / 60) });
}
