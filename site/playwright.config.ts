import { defineConfig, devices } from "@playwright/test";

// Runs against a production build (`pnpm build` first).
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // The default, half the cores, leaves a CI runner's 4 cores half idle while the tests wait on the
  // browser and the server.
  workers: process.env.CI ? "100%" : undefined,
  reporter: process.env.CI ? "github" : "list",
  // One time zone everywhere, so the pinned clock reads the same on any runner.
  use: {
    baseURL: "http://localhost:3100",
    timezoneId: "Europe/Zagreb",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm start --port 3100",
    url: "http://localhost:3100",
    // Never test a server left running from an older build.
    reuseExistingServer: false,
    // Accounts stay off even when .env.local holds their keys: Next keeps a variable already in
    // the environment, even an empty one, over .env.local, and an empty one counts as unset.
    env: { AUTH_SECRET: "", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "", DATABASE_URL: "" },
  },
});
