import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, formCsrfMiddleware } from "better-auth/api";
import type { GoogleOptions } from "better-auth/social-providers";
import type { AccountSettings } from "@/accounts/auth.helpers";

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const BASE_PATH = "/api/auth";
/** All the browser calls. The rest (the session, updating or deleting the user, accounts) is left
 * out, chiefly so no visitor can set their own `owner` or read it. */
const SERVED = new Set(["/sign-in/social", "/sign-out", "/callback/google"]);
/** Where a failure Better Auth can't send back to the page lands; the marker shows the notice. */
export const SIGN_IN_FAILED_URL = "/?signInFailed=1";

/** The id the site keys a person by: stable across sign-ins, unlike Better Auth's own user id,
 * which is new at every sign-in with no database. */
export const ownerOf = (googleSub: string): string => `google:${googleSub}`;

/** Sign-in with Google and no database: the session is an encrypted cookie holding the owner id,
 * name and picture. */
export function createAuth(settings: AccountSettings, google: Partial<GoogleOptions> = {}) {
  return betterAuth({
    secret: settings.secret,
    basePath: BASE_PATH,
    baseURL: settings.baseURL,
    // With no database Better Auth would re-issue the cookies, good for another 30 days, on a
    // read in a session's last 6 days; off, a session ends 30 days after sign-in.
    session: {
      expiresIn: SESSION_SECONDS,
      cookieCache: { refreshCache: false },
    },
    // Google's tokens aren't needed once the person is known.
    account: { storeAccountCookie: false },
    // Settable from the Google profile only: `answer` serves no endpoint that takes user fields.
    user: { additionalFields: { owner: { type: "string", required: true } } },
    telemetry: { enabled: false },
    advanced: {
      // Better Auth turns its Origin, callback URL and CSRF checks off under NODE_ENV=test; this
      // keeps the tests on production's behaviour.
      disableOriginCheck: false,
      // Vercel sets these to the visitor's address; Better Auth's sign-in rate limit keys on it.
      ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] },
    },
    onAPIError: { errorURL: SIGN_IN_FAILED_URL },
    socialProviders: {
      google: {
        clientId: settings.googleId,
        clientSecret: settings.googleSecret,
        // Google's consent screen then asks for the name and picture the header shows, no email.
        disableDefaultScope: true,
        scope: ["openid", "profile"],
        includeGrantedScopes: false,
        // A posted ID token skips the OAuth state, so one Google issued for this client
        // anywhere would sign its holder in; only the redirect flow is used.
        disableIdTokenSignIn: true,
        mapProfileToUser: (profile) => ({
          owner: ownerOf(profile.sub),
          // Better Auth requires an email; this one keeps a real one out of the cookie.
          email: `${randomUUID()}@user.invalid`,
          name: profile.name ?? "",
          image: profile.picture,
        }),
        ...google,
      },
    },
    // Better Auth puts the visitor's IP address and browser in the session, so in the cookie.
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, ipAddress: "", userAgent: "" } }),
        },
      },
    },
    hooks: {
      // Better Auth checks a sign-in's Origin only when it carries cookies, so another site could
      // start one for a first-time visitor; its form check refuses that.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/social") await formCsrfMiddleware(ctx);
      }),
      after: createAuthMiddleware(async (ctx) => {
        const newSession = ctx.context.newSession;
        // With no database Better Auth keeps users, accounts and sessions in memory for good;
        // the cookie is all a session needs.
        if (newSession) await ctx.context.internalAdapter.deleteUser(newSession.user.id);
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Answers a request to the sign-in routes, or 404 for one sign-in doesn't need. */
export function answer(auth: Auth, request: Request): Promise<Response> | Response {
  const path = new URL(request.url).pathname.slice(BASE_PATH.length);
  if (!SERVED.has(path)) return new Response(null, { status: 404 });
  return auth.handler(request);
}
