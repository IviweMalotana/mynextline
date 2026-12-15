import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { corsHeaders, preflight } from "@/lib/http";
import { MAX_CALL_SECONDS, addCoachedSeconds, endCall } from "@/lib/meter";
import { recordUsage } from "@/lib/usage";
import { dropRelay, getRelay } from "@/lib/deepgram-relay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/** Close the relay, charge the seconds that actually streamed, and hand back
 *  any final transcript lines Deepgram flushes on close. */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const relayId = new URL(req.url).searchParams.get("relay");
  const relay = getRelay(relayId);
  if (!relay || relay.companyId !== user.companyId) {
    return NextResponse.json({ error: "relay not found" }, { status: 404, headers: cors });
  }

  const seconds = Math.min(
    MAX_CALL_SECONDS,
    Math.max(0, Math.round((Date.now() - relay.startedAt) / 1000))
  );

  dropRelay(relayId);
  // Give Deepgram a moment to flush the last words before we read the queue.
  await new Promise((resolve) => setTimeout(resolve, 550));
  const messages = relay.messages.splice(0);

  endCall(user.companyId, relay.sessionId);
  if (seconds > 0) {
    try {
      await addCoachedSeconds(user.companyId, seconds);
      await recordUsage(user.companyId, { kind: "coach", seconds });
      if (relay.sessionId) {
        await db.session.update({
          where: { id: relay.sessionId },
          data: { durationSeconds: { increment: seconds } },
        });
      }
    } catch (error) {
      console.error("[meter] failed to record call", (error as Error).message);
    }
  }

  return NextResponse.json(
    { ok: true, seconds, messages },
    { headers: { ...cors, "cache-control": "no-store" } }
  );
}
