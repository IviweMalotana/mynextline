import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { coachTurn } from "@/lib/coaching/coach";
import { ensurePlaybook } from "@/lib/coaching/playbook";
import { recordUsage } from "@/lib/usage";
import { corsHeaders, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * One final transcript segment in, one coaching cue out.
 *
 * The transcript is stored, the playbook and company files are read, and the
 * cues are stored as an assistant message so the call can be replayed and
 * downloaded later.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const body = (await req.json().catch(() => null)) as
    | { sessionId?: string; text?: string }
    | null;
  const sessionId = body?.sessionId;
  const text = body?.text?.replace(/\s+/g, " ").trim();
  if (!sessionId || !text) {
    return NextResponse.json(
      { error: "sessionId and text are required" },
      { status: 400, headers: cors }
    );
  }

  const session = await db.session.findFirst({
    where: { id: sessionId, companyId: user.companyId },
  });
  if (!session) {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: cors });
  }
  if (session.endedAt) {
    return NextResponse.json(
      { error: "This call has ended." },
      { status: 409, headers: cors }
    );
  }

  await db.message.create({
    data: { sessionId, role: "client", content: text.slice(0, 4000) },
  });

  const [history, playbook] = await Promise.all([
    db.message.findMany({
      where: { sessionId, role: "client" },
      orderBy: { createdAt: "asc" },
      take: 80,
      select: { content: true },
    }),
    ensurePlaybook(user.companyId),
  ]);

  const previous = await db.message.findMany({
    where: { sessionId, role: "assistant" },
    orderBy: { createdAt: "desc" },
    take: 6,
    select: { content: true },
  });

  const previousCues = previous.flatMap((m) => {
    try {
      const parsed = JSON.parse(m.content) as { cues?: { say?: string }[] };
      return (parsed.cues ?? []).map((c) => c.say ?? "").filter(Boolean);
    } catch {
      return [];
    }
  });

  const result = await coachTurn({
    transcript: history.map((m) => m.content),
    playbook,
    companyId: user.companyId,
    previous: previousCues,
  });

  await db.message.create({
    data: {
      sessionId,
      role: "assistant",
      content: JSON.stringify({ cues: result.cues }),
      citations: "[]",
    },
  });

  if (result.tokensIn || result.tokensOut) {
    await recordUsage(user.companyId, {
      kind: "coach",
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });
  }

  return NextResponse.json(
    { cues: result.cues, model: result.model },
    { headers: cors }
  );
}
