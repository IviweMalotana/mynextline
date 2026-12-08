import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { env, features } from "@/lib/env";
import { corsHeaders, preflight } from "@/lib/http";
import {
  MAX_CALL_SECONDS,
  addCoachedSeconds,
  beginCall,
  endCall,
} from "@/lib/meter";
import { recordUsage } from "@/lib/usage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * Server-side audio bridge to Deepgram. The browser streams microphone chunks
 * here and the route attaches the long-lived key. No key reaches the client.
 *
 * This is also the only honest place to meter a call: the wallet is checked
 * before the stream opens, the stream is cut when the balance runs out, and the
 * seconds that actually flowed are charged when it closes.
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
  if (!req.body) {
    return NextResponse.json(
      { error: "No audio stream in the request." },
      { status: 400, headers: cors }
    );
  }

  const sessionId = new URL(req.url).searchParams.get("sessionId");
  let session: { id: string } | null = null;
  if (sessionId) {
    session = await db.session.findFirst({
      where: { id: sessionId, companyId: user.companyId },
      select: { id: true },
    });
    if (!session) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404, headers: cors }
      );
    }
  }

  const reservation = await beginCall(user.companyId, sessionId);
  if (!reservation.ok) {
    if (reservation.reason === "busy") {
      return NextResponse.json(
        { error: "Another call is already live on this account." },
        { status: 409, headers: cors }
      );
    }
    return NextResponse.json(
      {
        error:
          reservation.reason === "blocked"
            ? "This workspace is paused."
            : "You have used all the minutes on this plan.",
        reason: reservation.reason,
        remaining: reservation.remaining,
      },
      { status: 402, headers: cors }
    );
  }

  const startedAt = Date.now();
  // Never stream past the balance. The client sees the stream close and stops.
  const allowanceMs = Math.min(
    MAX_CALL_SECONDS * 1000,
    Math.max(0, reservation.remaining) * 60_000
  );

  let settled = false;
  const settle = async (measuredMs: number) => {
    if (settled) return;
    settled = true;

    const seconds = Math.min(
      MAX_CALL_SECONDS,
      Math.max(0, Math.round(measuredMs / 1000))
    );

    endCall(user.companyId, sessionId);

    if (seconds <= 0) return;

    try {
      await addCoachedSeconds(user.companyId, seconds);
      await recordUsage(user.companyId, { kind: "coach", seconds });
      if (session) {
        await db.session.update({
          where: { id: session.id },
          data: { durationSeconds: { increment: seconds } },
        });
      }
    } catch (error) {
      console.error("[meter] failed to charge call", (error as Error).message);
    }
  };

  const params = new URLSearchParams({
    model: env.DEEPGRAM_MODEL,
    language: "en",
    smart_format: "true",
    punctuate: "true",
    diarize: "true",
    interim_results: "true",
    utterance_end_ms: "1200",
    vad_events: "true",
  });

  const init = {
    method: "POST",
    headers: {
      authorization: `Token ${env.DEEPGRAM_API_KEY}`,
      "content-type": req.headers.get("content-type") ?? "audio/webm",
    },
    body: req.body,
    cache: "no-store",
    duplex: "half",
  } as RequestInit & { duplex: "half" };

  let upstream: Response;
  try {
    upstream = await fetch(`https://api.deepgram.com/v1/listen?${params}`, init);
  } catch (err) {
    endCall(user.companyId, sessionId);
    return NextResponse.json(
      { error: `Could not reach Deepgram: ${(err as Error).message}` },
      { status: 502, headers: cors }
    );
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    endCall(user.companyId, sessionId);
    return NextResponse.json(
      { error: `Deepgram ${upstream.status}`, detail: detail.slice(0, 300) },
      { status: 502, headers: cors }
    );
  }

  const reader = upstream.body.getReader();

  // Forward Deepgram's transcript while watching the clock. When the balance is
  // spent, end the stream cleanly rather than running up a bill.
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (;;) {
          if (Date.now() - startedAt >= allowanceMs) break;
          const { done, value } = await reader.read();
          if (done) break;
          if (value) controller.enqueue(value);
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      } finally {
        await settle(Date.now() - startedAt);
      }
    },
    cancel() {
      void reader.cancel().catch(() => {});
      void settle(Date.now() - startedAt);
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      ...cors,
      "content-type": upstream.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
