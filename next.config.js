/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // The file parsers are CommonJS/Node-only; load them at runtime.
    serverComponentsExternalPackages: ["pdf-parse", "mammoth"],
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
};

module.exports = nextConfig;
