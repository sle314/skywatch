import { describe, expect, it, vi } from "vitest";
import {
  accountSession,
  accountSettings,
  accountsEnabled,
  accountToken,
  ownerId,
  sessionToken,
} from "@/accounts/auth.helpers";

const keys = {
  AUTH_SECRET: "secret",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "google-secret",
  DATABASE_URL: "postgresql://example",
};

const google = { provider: "google", providerAccountId: "108234567890" };
// What Auth.js hands the callback at sign-in without an adapter: `sub` is a fresh random id.
const signInToken = {
  name: "Ana",
  email: "ana@example.org",
  picture: "https://lh3.example/a.png",
  sub: "0b5e7c1e-random",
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

describe("ownerId", () => {
  it("is the provider's own id for the person", () => {
    expect(ownerId(google)).toBe("google:108234567890");
  });
});

describe("accountToken", () => {
  it("takes the owner from the account at sign-in, not the random sub", () => {
    expect(accountToken({ token: signInToken, account: google })).toEqual({
      ownerId: "google:108234567890",
      name: "Ana",
      picture: "https://lh3.example/a.png",
    });
  });

  it("gives the same owner at every sign-in", () => {
    const again = accountToken({
      token: { ...signInToken, sub: "another-random" },
      account: google,
    });
    expect(again?.ownerId).toBe("google:108234567890");
  });

  it("keeps the token on later calls, however long after signing in", () => {
    const token = accountToken({ token: signInToken, account: google });
    // What Auth.js decodes from the cookie: the token with its own claims beside it.
    const decoded = { ...token, iat: 1, exp: 2, jti: "x" };
    expect(accountToken({ token: decoded })).toEqual(token);
  });

  it("ends a session whose token has no owner", () => {
    expect(accountToken({ token: signInToken })).toBeNull();
    expect(accountToken({ token: { ownerId: "" } })).toBeNull();
  });
});

describe("accountSession", () => {
  const renewed = "2027-01-19T09:00:00.000Z";

  it("holds only the renewed expiry, nothing naming the person", () => {
    const token = accountToken({ token: signInToken, account: google });
    const session = { expires: renewed, user: { name: "Ana", email: "ana@example.org" } };
    expect(
      accountSession({ session, token: { ...token, sub: "x", email: "ana@example.org" } }),
    ).toEqual({ expires: renewed });
  });

  it("reads an expiry handed as a date", () => {
    const token = accountToken({ token: signInToken, account: google }) ?? {};
    expect(accountSession({ session: { expires: new Date(renewed) }, token })).toEqual({
      expires: renewed,
    });
  });

  it("refuses a token without an owner rather than answer a partial session", () => {
    expect(() => accountSession({ session: { expires: renewed }, token: signInToken })).toThrow();
  });
});

describe("sessionToken", () => {
  it("reads the token auth() hands server code as the session's user", () => {
    const token = accountToken({ token: signInToken, account: google });
    const answer = token && accountSession({ session: { expires: "2027-01-19" }, token });
    expect(sessionToken({ user: token, ...answer })).toEqual(token);
  });

  it("reads a missing name or avatar as null", () => {
    expect(sessionToken({ user: { ownerId: "google:1" } })).toEqual({
      ownerId: "google:1",
      name: null,
      picture: null,
    });
  });

  it("is null when signed out or the user isn't a token", () => {
    expect(sessionToken(null)).toBeNull();
    expect(sessionToken({ user: { name: "Ana" } })).toBeNull();
    expect(sessionToken({ user: "google:1" })).toBeNull();
  });
});
