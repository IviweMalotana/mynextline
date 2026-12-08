import { env } from "./env";

// Chrome extension IDs are 32 characters from a-p. Unpacked extensions use the
// same shape, so this works for both development and the Web Store build.
const EXTENSION_ORIGIN = /^chrome-extension:\/\/[a-p]{32}$/;

function appOrigin(): string | null {
  try {
    return new URL(env.APP_URL).origin;
  } catch {
    return null;
  }
}

/**
 * CORS for the Chrome extension's API calls. The extension uses a bearer JWT
 * rather than a cross-site cookie, so credentials are not strictly required;
 * the header is kept for callers that still send the web session cookie.
 */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin) return {};

  const allowed = origin === appOrigin() || EXTENSION_ORIGIN.test(origin);
  if (!allowed) return {};

  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    vary: "Origin",
  };
}

export function preflight(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}
