/** @type {import('next').NextConfig} */
const desktopBuild = process.env.DESKTOP_BUILD === "1";

const nextConfig = {
  // The Windows installer runs the Next server itself; a standalone build keeps
  // the bundle small enough to ship and lets Electron spawn server.js.
  ...(desktopBuild ? { output: "standalone" } : {}),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self)",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },
  reactStrictMode: true,
  experimental: {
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
