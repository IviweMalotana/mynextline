import { NextResponse } from "next/server";
import {
  createExtensionToken,
  getCurrentUserForSession,
  readWebSessionFromRequest,
} from "@/lib/auth";
import { corsHeaders, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/**
 * The extension trades its cookie session for a short-lived bearer token
 * (two hours, extension audience). The web session JWT is never used as an API
 * bearer, so a stolen cookie token cannot be replayed cross-origin.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  if (!req.headers.get("origin") || Object.keys(cors).length === 0) {
    return NextResponse.json({ error: "origin not allowed" }, { status: 403 });
  }

  const session = await readWebSessionFromRequest(req);
  const user = await getCurrentUserForSession(session);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  const issued = await createExtensionToken(user.id);
  if (!issued) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }

  return NextResponse.json(issued, {
    headers: { ...cors, "cache-control": "no-store" },
  });
}
