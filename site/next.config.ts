import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const development = process.env.NODE_ENV === "development";
// 'unsafe-inline' scripts because pages are prerendered, and a nonce would make every page
// render per request; Leaflet places the map's tiles and markers with inline styles. No
// upgrade-insecure-requests: the browser tests serve a production build over http, and HSTS
// already keeps the live site on https.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Leaflet blanks a cancelled tile with a data: image. Google serves a signed-in visitor's
  // avatar from lh3 to lh6 and has moved between them; a wildcard would also let in
  // googleusercontent hosts that serve what other users upload.
  "img-src 'self' data: blob: https://tile.openstreetmap.org https://lh3.googleusercontent.com https://lh4.googleusercontent.com https://lh5.googleusercontent.com https://lh6.googleusercontent.com",
  "font-src 'self'",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "object-src 'none'",
  "base-uri 'self'",
  // A sign-in submitted before the page hydrates is a plain form post that redirects to Google,
  // and some browsers hold that redirect to form-action.
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join("; ");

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
  // HSTS comes from the host: Vercel sends it for every https site.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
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
