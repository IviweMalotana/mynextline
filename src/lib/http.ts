import { env } from "./env";

/**
 * Only the published whatsmynextline extension may call the API from a
 * chrome-extension:// origin. IDs are configured per environment: an arbitrary
 * extension must never be able to read a user's transcripts.
 */
function extensionOrigins(): Set<string> {
  const ids = env.EXTENSION_IDS.split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-p]{32}$/.test(id));
  return new Set(ids.map((id) => `chrome-extension://${id}`));
}

function appOrigin(): string | null {
  try {
    return new URL(env.APP_URL).origin;
  } catch {
    return null;
  }
}

/**
 * CORS for the allowlisted extension origin. The extension mints a short-lived
 * bearer token with its cookie, then calls the API with that token, so
 * credentials are only needed on the token endpoint.
 */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return {};

  const allowed = origin === appOrigin() || extensionOrigins().has(origin);
  if (!allowed) return {};

  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

export function preflight(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}
