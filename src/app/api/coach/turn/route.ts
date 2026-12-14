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

// Typed turns cost model tokens even though they do not stream audio, so they
// get their own budget: one a second, at most 30 a minute per workspace.
const turnLog = new Map<string, number[]>();

function checkTurnBudget(companyId: string): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const maxTurns = 30;
  const minGapMs = 1000;

  const recent = (turnLog.get(companyId) ?? []).filter((t) => now - t < windowMs);
  const last = recent[recent.length - 1] ?? 0;

  if (now - last < minGapMs) {
    return { ok: false, retryAfter: Math.ceil((minGapMs - (now - last)) / 1000) };
  }
  if (recent.length >= maxTurns) {
    return {
      ok: false,
      retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000),
    };
  }

  recent.push(now);
  turnLog.set(companyId, recent);
  return { ok: true, retryAfter: 0 };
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

  const budget = checkTurnBudget(user.companyId);
  if (!budget.ok) {
    return NextResponse.json(
      { error: "Too many coaching turns. Slow down." },
      {
        status: 429,
        headers: { ...cors, "retry-after": String(budget.retryAfter) },
      }
    );
  }

  const body = (await req.json().catch(() => null)) as
    | { sessionId?: string; text?: string }
    | null;
  const sessionId = body?.sessionId;
  const text = body?.text?.replace(/\s+/g, " ").trim().slice(0, 2000);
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
  if (session.mode !== "coach") {
    return NextResponse.json(
      { error: "This session is not a coaching call." },
      { status: 409, headers: cors }
    );
  }
  if (session.endedAt) {
    return NextResponse.json(
      { error: "This call has ended." },
      { status: 409, headers: cors }
    );
  }

  // A hard per-call ceiling on model spend, independent of the client.
  const cueCount = await db.message.count({
    where: { sessionId, role: "assistant" },
  });
  if (cueCount >= 200) {
    return NextResponse.json(
      { error: "This call has reached its cue limit." },
      { status: 429, headers: cors }
    );
  }

  await db.message.create({
    data: { sessionId, role: "client", content: text },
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
