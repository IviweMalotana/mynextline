import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { purgeExpiredData } from "@/lib/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(request: Request): boolean {
  if (!env.CRON_SECRET) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expected = Buffer.from(env.CRON_SECRET);
  const actual = Buffer.from(token);
  if (expected.length !== actual.length) return false;
  try {
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

async function run(request: Request): Promise<Response> {
  // Fail closed: without a secret, an unauthenticated caller cannot trigger a
  // destructive job. The npm script is the fallback for local runs.
  if (!authorised(request)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  try {
    const result = await purgeExpiredData();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("retention purge failed", error);
    return Response.json({ error: "Purge failed" }, { status: 500 });
  }
}

export async function GET(request: Request): Promise<Response> {
  return run(request);
}

export async function POST(request: Request): Promise<Response> {
  return run(request);
}
