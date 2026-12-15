import { NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { corsHeaders, preflight } from "@/lib/http";
import { getRelay } from "@/lib/deepgram-relay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/** Append one audio chunk to the relay and take back whatever Deepgram said. */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const relay = getRelay(new URL(req.url).searchParams.get("relay"));
  if (!relay || relay.companyId !== user.companyId) {
    return NextResponse.json({ error: "relay not found" }, { status: 404, headers: cors });
  }

  const buffer = new Uint8Array(await req.arrayBuffer());
  if (buffer.byteLength > 0 && !relay.closed) {
    try {
      relay.ws.send(buffer);
    } catch {
      /* socket closing; end route settles the call */
    }
  }

  const messages = relay.messages.splice(0);
  return NextResponse.json(
    { messages, closed: relay.closed },
    { headers: { ...cors, "cache-control": "no-store" } }
  );
}
