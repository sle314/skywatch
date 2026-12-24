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
  // Old addresses: the comparison was the start page, and lived at /all-cities before that; the
  // route had its own page. Next passes each one's query on. A day in the start page's address
  // was only ever the comparison's, and is sent on for now only (307), as / is a live page.
  redirects: async () => [
    { source: "/route", destination: "/", permanent: true },
    { source: "/all-cities", destination: "/compare", permanent: true },
    {
      source: "/",
      has: [{ type: "query", key: "date" }],
      destination: "/compare",
      permanent: false,
    },
  ],
  // HSTS and a content security policy depend on the host, so they are set where it's hosted.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        // OpenStreetMap's tile server requires the origin as Referer, so never `no-referrer`.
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
