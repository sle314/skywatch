import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // geonames.ts reads the town list from disk at request time. Tracing finds it today; this
  // keeps it in the deployment should that ever change.
  outputFileTracingIncludes: { "/api/towns": ["./src/routing/data/towns.tsv"] },
  // provider.ts imports every adapter, so tracing would bundle the list with /api/routes too.
  outputFileTracingExcludes: { "/api/routes": ["./src/routing/data/towns.tsv"] },
  // The comparison used to live here before it became the start page.
  redirects: async () => [{ source: "/all-cities", destination: "/", permanent: true }],
  // HSTS and a content security policy depend on the host, so they are set where it's hosted.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
