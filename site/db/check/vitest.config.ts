import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import site from "../../vitest.config.ts";

// Only `scripts/db-check.sh` runs this, with a database to check: `pnpm test` never sees it.
export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: site.resolve,
  test: {
    include: ["db/check/**/*.check.ts"],
    // Each call starts a psql, and the contract fills an account's 100 lists more than once.
    testTimeout: 300_000,
    hookTimeout: 60_000,
  },
});
