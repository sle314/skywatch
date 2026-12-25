import { afterEach, describe, expect, it, vi } from "vitest";
import { type Auth, answer, createAuth, ownerOf } from "@/accounts/create-auth";

const SETTINGS = {
  secret: "a-test-secret-long-enough-for-better-auth-0123456789",
  googleId: "test-client",
  googleSecret: "test-client-secret",
  baseURL: "http://localhost:3000",
};
/** Trusts a posted ID token instead of asking Google, so a test can sign in without it. */
const TRUSTING = { verifyIdToken: async () => true, disableIdTokenSignIn: false };
const DAY = 24 * 60 * 60 * 1000;
const EVIL = "https://evil.example";

/** An unsigned ID token as Google would send one. */
function idToken(claims: object): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256" })}.${part(claims)}.signature`;
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

async function signIn(auth: Auth, sub: string): Promise<Response> {
  const claims = {
    sub,
    email: `${sub}@example.test`,
    name: "Ana",
    picture: "https://lh3.googleusercontent.com/a/p",
  };
  return auth.api.signInSocial({
    body: { provider: "google", idToken: { token: idToken(claims) } },
    headers: new Headers({ "user-agent": "Test Browser", "x-forwarded-for": "203.0.113.9" }),
    asResponse: true,
  });
}

const request = (auth: Auth, path: string, init: RequestInit = {}) =>
  answer(auth, new Request(`${SETTINGS.baseURL}/api/auth${path}`, init));

const post = (auth: Auth, path: string, body: object, headers: Record<string, string> = {}) =>
  request(auth, path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: SETTINGS.baseURL, ...headers },
    body: JSON.stringify(body),
  });

const sessionOf = (auth: Auth, cookie: string) =>
  auth.api.getSession({ headers: new Headers({ cookie }) });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("signing in with Google, with no database", () => {
  const auth = createAuth(SETTINGS, TRUSTING);

  it("knows the person by their Google id alone, the same at every sign-in", async () => {
    const first = cookiesOf(await signIn(auth, "108234567890"));
    const again = cookiesOf(await signIn(createAuth(SETTINGS, TRUSTING), "108234567890"));
    const other = cookiesOf(await signIn(auth, "google-2"));
    expect((await sessionOf(auth, first))?.user.owner).toBe("google:108234567890");
    expect((await sessionOf(auth, again))?.user.owner).toBe("google:108234567890");
    expect((await sessionOf(auth, other))?.user.owner).toBe(ownerOf("google-2"));
  });

  it("keeps nothing of a sign-in in the server's memory, the cookie still signing in", async () => {
    const fresh = createAuth(SETTINGS, TRUSTING);
    const cookie = cookiesOf(await signIn(fresh, "google-6"));
    const context = await fresh.$context;
    for (const model of ["user", "account", "session"]) {
      expect(await context.adapter.count({ model })).toBe(0);
    }
    expect((await sessionOf(fresh, cookie))?.user.owner).toBe(ownerOf("google-6"));
  });

  it("keeps the name and picture, but no email, IP address or browser", async () => {
    const session = await sessionOf(auth, cookiesOf(await signIn(auth, "google-3")));
    expect(session?.user.name).toBe("Ana");
    expect(session?.user.image).toBe("https://lh3.googleusercontent.com/a/p");
    expect(session?.user.email).toMatch(/@user\.invalid$/);
    expect(session?.user.email).not.toContain("google-3");
    expect([session?.session.ipAddress, session?.session.userAgent]).toEqual(["", ""]);
  });

  it("re-issues no cookie late in a session, which ends 30 days after sign-in", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const cookie = cookiesOf(await signIn(auth, "google-11"));
    vi.setSystemTime(Date.now() + 25 * DAY);
    const late = await auth.api.getSession({ headers: new Headers({ cookie }), asResponse: true });
    expect((await late.json()).user.owner).toBe(ownerOf("google-11"));
    expect(late.headers.getSetCookie()).toEqual([]);
    vi.setSystemTime(Date.now() + 6 * DAY);
    expect(await sessionOf(auth, cookie)).toBeNull();
  });

  it("has no session for a cookie made with another secret", async () => {
    const other = createAuth(
      { ...SETTINGS, secret: "another-secret-long-enough-0123456789ab" },
      TRUSTING,
    );
    const cookie = cookiesOf(await signIn(other, "google-1"));
    expect(await sessionOf(auth, cookie)).toBeNull();
  });

  it("serves only sign-in, its callback and sign-out, so no one can read or set an owner", async () => {
    const cookie = cookiesOf(await signIn(auth, "google-4"));
    for (const path of ["/get-session", "/get-session?disableCookieCache=true", "/ok"]) {
      const response = await request(auth, path, { headers: { cookie } });
      expect(response.status).toBe(404);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    for (const path of ["/update-user", "/delete-user", "/list-accounts", "/sign-up/email"]) {
      const response = await post(auth, path, { owner: "google:someone-else" }, { cookie });
      expect(response.status).toBe(404);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    expect((await sessionOf(auth, cookie))?.user.owner).toBe(ownerOf("google-4"));
  });

  it("refuses a posted ID token unless it is turned back on", async () => {
    const strict = createAuth(SETTINGS, { verifyIdToken: async () => true });
    await expect(signIn(strict, "google-9")).resolves.toHaveProperty("status", 404);
  });

  it("names and marks its cookies secure on an https site", async () => {
    const secure = createAuth({ ...SETTINGS, baseURL: "https://example.test" }, TRUSTING);
    const cookies = (await signIn(secure, "google-12")).headers.getSetCookie();
    const token = cookies.find((cookie) =>
      cookie.startsWith("__Secure-better-auth.session_token="),
    );
    expect(token).toMatch(/; Secure/i);
  });
});

describe("the redirect through Google", () => {
  const auth = createAuth(SETTINGS);

  /** Starts a sign-in the way the page does, with an `owner` smuggled into the body. */
  async function start() {
    const response = await post(auth, "/sign-in/social", {
      provider: "google",
      callbackURL: "/compare?city=1",
      errorCallbackURL: "/compare?city=1&signInFailed=1",
      owner: "google:someone-else",
      additionalData: { owner: "google:someone-else" },
    });
    expect(response.status).toBe(200);
    return { url: new URL((await response.json()).url), cookie: cookiesOf(response) };
  }

  const callback = (query: string, cookie: string) =>
    request(auth, `/callback/google?${query}`, { headers: { cookie } });

  it("asks Google for the name and picture alone, coming back to this site", async () => {
    const { url, cookie } = await start();
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe("openid profile");
    expect(url.searchParams.has("include_granted_scopes")).toBe(false);
    expect(url.searchParams.get("redirect_uri")).toBe(
      `${SETTINGS.baseURL}/api/auth/callback/google`,
    );
    expect(cookie).toContain("better-auth.oauth_state=");
  });

  it("signs in as the Google id, ignoring what was smuggled in, and signs out", async () => {
    // Google's token endpoint, answering the code with an ID token.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          access_token: "access",
          token_type: "Bearer",
          expires_in: 3600,
          id_token: idToken({ sub: "google-10", name: "Ana" }),
        }),
      ),
    );
    const { url, cookie } = await start();
    const state = encodeURIComponent(url.searchParams.get("state") ?? "");
    const back = await callback(`code=code&state=${state}`, cookie);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe("/compare?city=1");
    const session = cookiesOf(back);
    expect(session).not.toMatch(/(^|; )(__Secure-)?better-auth\.account_data/);
    expect((await sessionOf(auth, session))?.user.owner).toBe(ownerOf("google-10"));

    const out = await post(auth, "/sign-out", {}, { cookie: session });
    expect(out.status).toBe(200);
    const expired = out.headers.getSetCookie().filter((c) => /Max-Age=0/i.test(c));
    expect(expired.some((c) => c.startsWith("better-auth.session_token="))).toBe(true);
    expect(expired.some((c) => c.startsWith("better-auth.session_data="))).toBe(true);
    // The earlier Auth.js sign-in's cookies too, as a rollback would read them.
    const authjs = [
      "authjs.session-token",
      "__Secure-authjs.session-token.1",
      "__Host-authjs.csrf-token",
      "authjs.callback-url",
      "__Secure-authjs.callback-url",
    ];
    for (const name of authjs) {
      const expiry = expired.find((c) => c.startsWith(`${name}=;`));
      expect(expiry).toMatch(/; Path=\//);
      expect(/; Secure/.test(expiry ?? "")).toBe(name.startsWith("__"));
    }
    expect(await sessionOf(auth, cookiesOf(out))).toBeNull();
  });

  it("refuses, setting no cookie, a request from another site or sending the person to one", async () => {
    const signedIn = cookiesOf(await signIn(createAuth(SETTINGS, TRUSTING), "google-13"));
    const refused = [
      post(auth, "/sign-in/social", { provider: "google", callbackURL: "/" }, { origin: EVIL }),
      post(auth, "/sign-in/social", { provider: "google", callbackURL: "//evil.example/" }),
      post(auth, "/sign-in/social", {
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: `${EVIL}/`,
      }),
      post(auth, "/sign-out", {}, { cookie: signedIn, origin: EVIL }),
      request(auth, "/sign-in/social", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
          "sec-fetch-mode": "navigate",
        },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      }),
    ];
    for (const response of await Promise.all(refused)) {
      expect(response.status).toBe(403);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
  });

  it("lands a cancelled or forged callback on the failure marker, signed out", async () => {
    const { url, cookie } = await start();
    const state = encodeURIComponent(url.searchParams.get("state") ?? "");
    const cases: [string, string, RegExp][] = [
      [`error=access_denied&state=${state}`, cookie, /^\/compare\?city=1&signInFailed=1&error=/],
      [`code=code&state=${state}`, "", /^\/\?signInFailed=1&error=/],
      ["code=code&state=another", cookie, /^\/compare\?city=1&signInFailed=1&error=/],
    ];
    for (const [query, cookies, landing] of cases) {
      const back = await callback(query, cookies);
      expect(back.status).toBe(302);
      expect(back.headers.get("location")).toMatch(landing);
      expect(cookiesOf(back)).not.toContain("session_token=");
    }
  });
});
