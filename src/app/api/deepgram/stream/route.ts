import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { corsHeaders, preflight } from "@/lib/http";
import { beginCall, endCall } from "@/lib/meter";
import { startRelay } from "@/lib/deepgram-relay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * Open a transcription relay. The browser posts audio chunks to
 * /api/deepgram/stream/chunk and reads queued transcript lines back from each
 * response. A single endless request body did not survive the Next runtime's
 * upload buffering, which hung "Start mic" on Connecting.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }
  if (!features.deepgram) {
    return NextResponse.json(
      { error: "DEEPGRAM_API_KEY is not configured on this deployment." },
      { status: 503, headers: cors }
    );
  }

  const sessionId = new URL(req.url).searchParams.get("sessionId");
  if (sessionId) {
    const session = await db.session.findFirst({
      where: { id: sessionId, companyId: user.companyId },
      select: { id: true },
    });
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404, headers: cors });
    }
  }

  const reservation = await beginCall(user.companyId, sessionId);
  if (!reservation.ok) {
    return NextResponse.json(
      { error: reservation.reason === "busy" ? "Another call is already live on this account." : "Could not start the call." },
      { status: reservation.reason === "busy" ? 409 : 402, headers: cors }
    );
  }

  try {
    const relay = await startRelay({ sessionId, companyId: user.companyId });
    return NextResponse.json(
      { relayId: relay.id, chunkUrl: `/api/deepgram/stream/chunk?relay=${relay.id}`, endUrl: `/api/deepgram/stream/end?relay=${relay.id}` },
      { headers: { ...cors, "cache-control": "no-store" } }
    );
  } catch (error) {
    endCall(user.companyId, sessionId);
    return NextResponse.json(
      { error: (error as Error).message || "Could not reach Deepgram." },
      { status: 502, headers: cors }
    );
  }
}
