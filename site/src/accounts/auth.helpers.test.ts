import { describe, expect, it } from "vitest";
import {
  accountSession,
  accountsEnabled,
  accountToken,
  ownerId,
  SESSION_SECONDS,
} from "@/accounts/auth.helpers";

const keys = {
  AUTH_SECRET: "secret",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "google-secret",
  DATABASE_URL: "postgresql://example",
};

const SIGN_IN = Date.UTC(2026, 11, 20, 9);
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

describe("ownerId", () => {
  it("is the provider's own id for the person", () => {
    expect(ownerId(google)).toBe("google:108234567890");
  });
});

describe("accountToken", () => {
  it("takes the owner from the account at sign-in, not the random sub", () => {
    const token = accountToken({ token: signInToken, account: google }, SIGN_IN);
    expect(token).toEqual({
      ownerId: "google:108234567890",
      name: "Ana",
      picture: "https://lh3.example/a.png",
      signedInAt: SIGN_IN / 1000,
    });
  });

  it("gives the same owner at every sign-in", () => {
    const again = accountToken(
      { token: { ...signInToken, sub: "another-random" }, account: google },
      SIGN_IN + 86_400_000,
    );
    expect(again?.ownerId).toBe("google:108234567890");
  });

  it("keeps the token on later calls, without an account", () => {
    const token = accountToken({ token: signInToken, account: google }, SIGN_IN);
    expect(accountToken({ token: { ...token } }, SIGN_IN + 3_600_000)).toEqual(token);
  });

  it("ends the session 30 days after sign-in, however often it was read", () => {
    const token = accountToken({ token: signInToken, account: google }, SIGN_IN);
    const end = SIGN_IN + SESSION_SECONDS * 1000;
    expect(accountToken({ token: { ...token } }, end - 1000)).not.toBeNull();
    expect(accountToken({ token: { ...token } }, end)).toBeNull();
  });

  it("ends a session whose token has no owner", () => {
    expect(accountToken({ token: signInToken }, SIGN_IN)).toBeNull();
    expect(accountToken({ token: { ownerId: "", signedInAt: 1 } }, SIGN_IN)).toBeNull();
    expect(accountToken({ token: { ownerId: "google:1" } }, SIGN_IN)).toBeNull();
  });
});

describe("accountSession", () => {
  it("holds only the id, name and avatar, and the fixed expiry", () => {
    const token = accountToken({ token: signInToken, account: google }, SIGN_IN);
    expect(accountSession({ token: { ...token, sub: "x", email: "ana@example.org" } })).toEqual({
      user: { id: "google:108234567890", name: "Ana", image: "https://lh3.example/a.png" },
      expires: "2027-01-19T09:00:00.000Z",
    });
  });

  it("reads a missing name or avatar as null", () => {
    const token = accountToken({ token: {}, account: google }, SIGN_IN);
    expect(accountSession({ token: { ...token } }).user).toEqual({
      id: "google:108234567890",
      name: null,
      image: null,
    });
  });

  it("refuses a token without an owner rather than answer a partial session", () => {
    expect(() => accountSession({ token: signInToken })).toThrow();
  });
});
