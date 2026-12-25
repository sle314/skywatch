import { describe, expect, it, vi } from "vitest";
import { accountSettings, accountsEnabled } from "@/accounts/auth.helpers";

const keys = {
  AUTH_SECRET: "secret",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "google-secret",
  DATABASE_URL: "postgresql://example",
};

describe("accountsEnabled", () => {
  it("needs all four variables", () => {
    expect(accountsEnabled(keys)).toBe(true);
    for (const name of Object.keys(keys)) {
      expect(accountsEnabled({ ...keys, [name]: undefined })).toBe(false);
    }
  });

  it("counts an empty variable as unset", () => {
    expect(accountsEnabled({ ...keys, AUTH_SECRET: "" })).toBe(false);
  });
});

describe("accountSettings", () => {
  const vercel = { VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "skywatch.example" };

  it.each([
    [
      "the site's address first",
      { SITE_URL: "https://weather.example/x", ...vercel },
      "https://weather.example",
    ],
    ["Vercel's production domain", vercel, "https://skywatch.example"],
    [
      "Vercel's domain only in production",
      { ...vercel, VERCEL_ENV: "preview", BETTER_AUTH_URL: "http://localhost:3000/api/auth" },
      "http://localhost:3000",
    ],
    ["dev's own address", { NODE_ENV: "development" }, "http://localhost:3000"],
  ])("takes %s as the base URL", (_, env, baseURL) => {
    expect(accountSettings({ ...keys, ...env })).toEqual({
      secret: "secret",
      googleId: "id",
      googleSecret: "google-secret",
      baseURL,
    });
  });

  it("is off with an account variable missing", () => {
    expect(accountSettings({ ...keys, DATABASE_URL: "", NODE_ENV: "development" })).toBeNull();
  });

  it("is off in production without the site's address, saying why", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(accountSettings({ ...keys, NODE_ENV: "production" })).toBeNull();
    expect(warn).toHaveBeenCalledWith("sign_in_off_site_url_missing");
    warn.mockRestore();
  });
});
