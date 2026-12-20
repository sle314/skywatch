import { afterEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import { auth } from "@/accounts/auth";
import { accountState, currentOwner } from "@/accounts/session";

// Auth.js itself is never loaded: `auth` is the only part these read.
vi.mock("@/accounts/auth", () => ({ auth: vi.fn() }));

const authMock = vi.mocked(auth as () => Promise<unknown>);

function enableAccounts() {
  vi.stubEnv("AUTH_SECRET", "secret");
  vi.stubEnv("AUTH_GOOGLE_ID", "id");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-secret");
  vi.stubEnv("DATABASE_URL", "postgresql://example");
}

/** What `auth()` answers signed in: the token as `user`, beside the session callback's answer. */
const signedIn = (token: { name?: string; picture?: string }) => ({
  user: { ownerId: "google:1", ...token },
  expires: "2027-01-19T09:00:00.000Z",
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  authMock.mockReset();
});

describe("currentOwner", () => {
  it("reads the owner id from the token auth() hands server code", async () => {
    enableAccounts();
    authMock.mockResolvedValue(signedIn({ name: "Ana" }));
    expect(await currentOwner()).toBe("google:1");
  });

  it("is null when signed out", async () => {
    enableAccounts();
    authMock.mockResolvedValue(null);
    expect(await currentOwner()).toBeNull();
  });

  it("is null when the session can't be read", async () => {
    enableAccounts();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    authMock.mockRejectedValue(new TypeError("Invalid URL"));
    expect(await currentOwner()).toBeNull();
    expect(warn).toHaveBeenCalledWith("session_read_failed", { error: "Invalid URL" });
  });

  it("is null without calling auth when accounts are off", async () => {
    enableAccounts();
    vi.stubEnv("AUTH_GOOGLE_SECRET", "");
    expect(await currentOwner()).toBeNull();
    expect(authMock).not.toHaveBeenCalled();
  });
});

describe("accountState", () => {
  it("says accounts are off without calling auth", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    expect(await accountState()).toEqual({ enabled: false });
    expect(authMock).not.toHaveBeenCalled();
  });

  it("gives the signed-in person's name, avatar and account fingerprint only", async () => {
    enableAccounts();
    authMock.mockResolvedValue(signedIn({ name: "Ana", picture: "https://lh3.example/a.png" }));
    expect(await accountState()).toEqual({
      enabled: true,
      user: {
        name: "Ana",
        image: "https://lh3.example/a.png",
        account: accountFingerprint("google:1", "secret"),
      },
    });
  });

  it("counts a session without a token as signed out", async () => {
    enableAccounts();
    authMock.mockResolvedValue({ user: { name: "Ana" }, expires: "2027-01-19T09:00:00.000Z" });
    expect(await accountState()).toEqual({ enabled: true, user: null });
  });

  it("answers signed out when the session can't be read", async () => {
    enableAccounts();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    authMock.mockRejectedValue(new TypeError("Invalid URL"));
    expect(await accountState()).toEqual({ enabled: true, user: null });
    expect(warn).toHaveBeenCalledWith("session_read_failed", { error: "Invalid URL" });
  });

  it("lets Next's own control-flow errors through", async () => {
    enableAccounts();
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/;307;",
    });
    authMock.mockRejectedValue(redirect);
    await expect(accountState()).rejects.toBe(redirect);
  });
});
