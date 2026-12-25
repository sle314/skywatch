import { headers } from "next/headers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import { siteAuth } from "@/accounts/auth";
import { type Auth, createAuth } from "@/accounts/create-auth";
import { accountState, currentOwner } from "@/accounts/session";

vi.mock("@/accounts/auth", () => ({ siteAuth: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

const SECRET = "a-test-secret-long-enough-for-better-auth-0123456789";
const siteAuthMock = vi.mocked(siteAuth);
const getSession = vi.fn();

/** Accounts on, with Better Auth's session read answering `session`. */
function signedIn(session: unknown) {
  vi.stubEnv("AUTH_SECRET", SECRET);
  getSession.mockImplementation(async () => session);
  siteAuthMock.mockReturnValue({ api: { getSession } } as unknown as Auth);
}

const user = (fields: object) => ({ user: { owner: "google:1", ...fields }, session: {} });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  siteAuthMock.mockReset();
  getSession.mockReset();
  vi.mocked(headers).mockClear();
});

describe("currentOwner", () => {
  it("reads the owner id from the session", async () => {
    signedIn(user({ name: "Ana" }));
    expect(await currentOwner()).toBe("google:1");
  });

  it("is null when signed out", async () => {
    signedIn(null);
    expect(await currentOwner()).toBeNull();
  });

  it("is null when the session can't be read", async () => {
    signedIn(null);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getSession.mockRejectedValue(new TypeError("Invalid URL"));
    expect(await currentOwner()).toBeNull();
    expect(warn).toHaveBeenCalledWith("session_read_failed", { error: "Invalid URL" });
  });

  it("is null without reading a session when accounts are off", async () => {
    siteAuthMock.mockReturnValue(null);
    expect(await currentOwner()).toBeNull();
    expect(headers).not.toHaveBeenCalled();
  });
});

describe("accountState", () => {
  it("says accounts are off without reading a session", async () => {
    siteAuthMock.mockReturnValue(null);
    expect(await accountState()).toEqual({ enabled: false });
    expect(headers).not.toHaveBeenCalled();
  });

  it("gives the signed-in person's name, picture and account fingerprint only", async () => {
    signedIn(user({ name: "Ana", image: "https://lh3.example/a.png", email: "x@user.invalid" }));
    expect(await accountState()).toEqual({
      enabled: true,
      user: {
        name: "Ana",
        image: "https://lh3.example/a.png",
        account: accountFingerprint("google:1", SECRET),
      },
    });
  });

  it("counts a session without an owner as signed out", async () => {
    signedIn(user({ owner: "", name: "Ana" }));
    expect(await accountState()).toEqual({ enabled: true, user: null });
  });

  it("lets Next's own control-flow errors through", async () => {
    signedIn(null);
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/;307;",
    });
    getSession.mockRejectedValue(redirect);
    await expect(accountState()).rejects.toBe(redirect);
  });
});

describe("reading a real Better Auth session", () => {
  it("answers the old contract: the owner id and its fingerprint", async () => {
    const settings = { secret: SECRET, googleId: "id", googleSecret: "s", baseURL: "http://x" };
    const auth = createAuth(settings, {
      verifyIdToken: async () => true,
      disableIdTokenSignIn: false,
    });
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const token = `${part({ alg: "RS256" })}.${part({ sub: "108234567890", name: "Ana" })}.sig`;
    const response = await auth.api.signInSocial({
      body: { provider: "google", idToken: { token } },
      asResponse: true,
    });
    const cookie = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    vi.stubEnv("AUTH_SECRET", SECRET);
    siteAuthMock.mockReturnValue(auth);
    vi.mocked(headers).mockResolvedValue(new Headers({ cookie }));

    expect(await currentOwner()).toBe("google:108234567890");
    expect(await accountState()).toEqual({
      enabled: true,
      user: {
        name: "Ana",
        image: null,
        account: accountFingerprint("google:108234567890", SECRET),
      },
    });
  });
});
