import { NextResponse, type NextRequest } from "next/server";

// The bundled desktop server listens on 127.0.0.1 only. Without a Host check, a
// malicious page could use DNS rebinding (evil.example -> 127.0.0.1) to become
// same-origin with the app and read the user's workspace. Reject anything that
// is not addressed to localhost.
const localEdition = process.env.LOCAL_EDITION === "1";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function isLocalHostname(value: string): boolean {
  return LOCAL_HOSTS.has(value.toLowerCase());
}

export function middleware(request: NextRequest) {
  // The image optimiser is unused and is the subject of unauthenticated RCE
  // advisories in the current Next line. Serve nothing from it.
  if (request.nextUrl.pathname.startsWith("/_next/image")) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (!localEdition) return NextResponse.next();

  const host = request.headers.get("host") ?? "";
  const hostname = (host.split(":")[0] ?? "").toLowerCase();

  if (!isLocalHostname(hostname)) {
    return new NextResponse("whatsmynextline only accepts requests from this PC.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Another local page is same-site, so SameSite=Lax does not stop it from
  // posting here. Require state-changing requests to come from a local origin.
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (
          (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") ||
          !isLocalHostname(originUrl.hostname)
        ) {
          return new NextResponse("Cross-origin request refused.", {
            status: 403,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
      } catch {
        return new NextResponse("Invalid origin.", { status: 403 });
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/:path*",
};
