import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the sign-in route", () => {
  it("answers 404 to everything while accounts are off", async () => {
    for (const name of ["AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "DATABASE_URL"]) {
      vi.stubEnv(name, "");
    }
    const url = "http://localhost:3000/api/auth";
    expect((await GET(new Request(`${url}/callback/google`))).status).toBe(404);
    expect((await POST(new Request(`${url}/sign-in/social`, { method: "POST" }))).status).toBe(404);
  });

  it("serves sign-in but no session read with accounts on", async () => {
    vi.stubEnv("AUTH_SECRET", "a-secret-long-enough-for-better-auth-tests");
    vi.stubEnv("AUTH_GOOGLE_ID", "id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "google-secret");
    vi.stubEnv("DATABASE_URL", "postgresql://example");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.resetModules();
    const route = await import("./route");
    const url = "http://localhost:3000/api/auth";
    expect((await route.GET(new Request(`${url}/callback/google`))).status).toBe(302);
    expect((await route.GET(new Request(`${url}/get-session`))).status).toBe(404);
  });
});
