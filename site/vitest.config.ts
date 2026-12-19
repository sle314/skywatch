import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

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
    include: ["src/**/*.test.{ts,tsx}", "lint/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
