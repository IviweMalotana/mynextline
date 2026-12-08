import { NextResponse, type NextRequest } from "next/server";

// The bundled desktop server listens on 127.0.0.1 only. Without a Host check, a
// malicious page could use DNS rebinding (evil.example -> 127.0.0.1) to become
// same-origin with the app and read the user's workspace. Reject anything that
// is not addressed to localhost.
const localEdition = process.env.LOCAL_EDITION === "1";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function middleware(request: NextRequest) {
  if (!localEdition) return NextResponse.next();

  const host = request.headers.get("host") ?? "";
  const hostname = (host.split(":")[0] ?? "").toLowerCase();

  if (LOCAL_HOSTS.has(hostname)) return NextResponse.next();

  return new NextResponse("Sales Assist only accepts requests from this PC.", {
    status: 403,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export const config = {
  matcher: "/:path*",
};
