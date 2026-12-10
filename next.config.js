/** @type {import('next').NextConfig} */
const desktopBuild = process.env.DESKTOP_BUILD === "1";
const localEdition = process.env.LOCAL_EDITION === "1";

const nextConfig = {
  // The Windows installer runs the Next server itself; a standalone build keeps
  // the bundle small enough to ship and lets Electron spawn server.js.
  ...(desktopBuild ? { output: "standalone" } : {}),
  async rewrites() {
    return [
      // The image optimiser is unused. Block it at the routing layer so the
      // handler behind unauthenticated RCE advisories is unreachable.
      { source: "/_next/image", destination: "/api/blocked" },
    ];
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), geolocation=(), microphone=(self)",
      },
      {
        key: "Content-Security-Policy",
        value:
          "default-src 'self'; script-src 'self' 'unsafe-inline'; " +
          "style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
          "font-src 'self' data:; connect-src 'self'; " +
          "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
      },
    ];

    // HSTS over plain-HTTP localhost would pin the loopback origin in the
    // browser for a year; the desktop edition must not send it.
    if (!localEdition) {
      securityHeaders.splice(4, 0, {
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [{ source: "/:path*", headers: securityHeaders }];
  },
  reactStrictMode: true,
  experimental: {
    instrumentationHook: true,
    // The file parsers are CommonJS/Node-only; load them at runtime.
    serverComponentsExternalPackages: ["pdf-parse", "mammoth"],
    serverActions: {
      bodySizeLimit: "15mb",
    },
    ...(desktopBuild
      ? {
          // Prisma's query engine and the two runtime parsers are easy for the
          // standalone tracer to miss.
          outputFileTracingIncludes: {
            "/**/*": [
              "./node_modules/.prisma/client/**/*",
              "./node_modules/@prisma/client/**/*",
              "./node_modules/pdf-parse/**/*",
              "./node_modules/mammoth/**/*",
            ],
          },
        }
      : {}),
  },
};

module.exports = nextConfig;
