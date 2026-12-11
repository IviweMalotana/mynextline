import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Liveness plus a database round-trip, for an uptime monitor. It deliberately
 * returns nothing about the deployment, so it is safe to leave public.
 */
export async function GET(): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return Response.json({ ok: true, db: "up" }, { headers });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503, headers });
  }
}
