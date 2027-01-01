import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// One time zone everywhere, as in the browser tests: CI runs in UTC, a laptop often not.
process.env.TZ = "Europe/Zagreb";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path("./src"),
      // Next.js resolves this guard itself; outside it, server modules load as they are.
      "server-only": path("./node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "lint/**/*.test.ts"],
  },
});
