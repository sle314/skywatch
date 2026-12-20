import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signIn } from "@/accounts/auth";
import { signInWithGoogle } from "@/accounts/sign-in";

vi.mock("@/accounts/auth", () => ({ signIn: vi.fn(async () => undefined) }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: vi.fn(),
}));

function enableAccounts() {
  vi.stubEnv("AUTH_SECRET", "secret");
  vi.stubEnv("AUTH_GOOGLE_ID", "id");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-secret");
  vi.stubEnv("DATABASE_URL", "postgresql://example");
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(signIn).mockReset();
  vi.mocked(redirect).mockReset();
});

describe("signInWithGoogle", () => {
  it("starts Google's sign-in when accounts are on", async () => {
    enableAccounts();
    await signInWithGoogle();
    expect(signIn).toHaveBeenCalledWith("google");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("does nothing when accounts are off", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    await signInWithGoogle();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("lets Next's redirect to Google through", async () => {
    enableAccounts();
    const toGoogle = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;https://accounts.google.com/;307;",
    });
    vi.mocked(signIn).mockRejectedValue(toGoogle);
    await expect(signInWithGoogle()).rejects.toBe(toGoogle);
    expect(console.warn).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends a failed sign-in to the start page's notice", async () => {
    enableAccounts();
    vi.mocked(signIn).mockRejectedValue(new Error("discovery failed"));
    await signInWithGoogle();
    expect(console.warn).toHaveBeenCalledWith("sign_in_failed", { error: "discovery failed" });
    expect(redirect).toHaveBeenCalledWith("/?error=Configuration");
  });
});
