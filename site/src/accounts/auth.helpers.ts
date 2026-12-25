import { siteAddress } from "@/shared/site-url";

type Env = Readonly<Record<string, string | undefined>>;

/** Every variable accounts need: the session secret, the Google OAuth client and the list store. */
const ACCOUNT_VARIABLES = [
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "DATABASE_URL",
] as const;

/** A session lasts 30 days from the last visit: each visit renews it (`session-refresh.ts`). */
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

/** Whether sign-in is offered: all four variables set, an empty one counting as unset. */
export function accountsEnabled(env: Env): boolean {
  return ACCOUNT_VARIABLES.every((name) => Boolean(env[name]));
}

export interface AccountSettings {
  secret: string;
  googleId: string;
  googleSecret: string;
  /** The site's own address: Google's callback and the only origin sign-in is accepted from. */
  baseURL: string;
}

/** What sign-in is built from, or null when accounts are off or the site's address is unknown. */
export function accountSettings(env: Env): AccountSettings | null {
  const { AUTH_SECRET: secret, AUTH_GOOGLE_ID: googleId, AUTH_GOOGLE_SECRET: googleSecret } = env;
  if (!secret || !googleId || !googleSecret || !accountsEnabled(env)) return null;
  const baseURL = siteBaseURL(env);
  // Without it Better Auth would build Google's callback from the request's Host header.
  if (!baseURL) {
    console.warn("sign_in_off_site_url_missing");
    return null;
  }
  return { secret, googleId, googleSecret, baseURL };
}

function siteBaseURL(env: Env): string | null {
  const site = siteAddress(env.SITE_URL);
  if (site) return site.origin;
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  const betterAuth = siteAddress(env.BETTER_AUTH_URL, "better_auth_url_invalid");
  if (betterAuth) return betterAuth.origin;
  // `pnpm dev` is pinned to this port.
  if (env.NODE_ENV === "development") return "http://localhost:3000";
  return null;
}

/** The provider's own stable id for the person (Google's `sub`), prefixed with the provider. */
export function ownerId(account: { provider: string; providerAccountId: string }): string {
  return `${account.provider}:${account.providerAccountId}`;
}

/** What the encrypted session cookie holds. */
export type AccountToken = {
  ownerId: string;
  name: string | null;
  picture: string | null;
};

/** What `/api/auth/session` answers for a signed-in person: nothing about who they are. */
export type AccountSession = { expires: string };

type TokenIn = Record<string, unknown> & { name?: string | null; picture?: string | null };

/** Auth.js's `jwt` callback: on sign-in (`account` given) the token is built from the account,
 * later calls keep it. Answering null ends the session. */
export function accountToken({
  token,
  account,
}: {
  token: TokenIn;
  account?: { provider: string; providerAccountId: string } | null;
}): AccountToken | null {
  if (account) {
    // Not `token.sub`: without a database adapter Auth.js fills it with a new random id at
    // every sign-in, so lists saved under it would be lost at the next one.
    return { ownerId: ownerId(account), name: token.name ?? null, picture: token.picture ?? null };
  }
  return keptToken(token);
}

/** Auth.js's `session` callback, whose answer `/api/auth/session` serves to the browser as it
 * is. It leaves out `user`, so `auth()`, which answers `{ user: token, ...answer }` on the server
 * alone, hands server code the token (`sessionToken`) while the browser never gets the owner id.
 * `session.expires` is the renewed expiry Auth.js has just set on the cookie. */
export function accountSession({
  session,
  token,
}: {
  session: { expires: string | Date };
  token: Record<string, unknown>;
}): AccountSession {
  // `accountToken` runs first on the same request and ends a session without an owner, so
  // this is never reached; throwing makes Auth.js answer no session rather than a partial one.
  if (!keptToken(token)) throw new Error("session_token_unreadable");
  const { expires } = session;
  return { expires: typeof expires === "string" ? expires : expires.toISOString() };
}

/** The token `auth()` answers as its session's `user` (see `accountSession`); null when signed
 * out or it isn't one. */
export function sessionToken(session: { user?: unknown } | null | undefined): AccountToken | null {
  const user = session?.user;
  return typeof user === "object" && user !== null ? keptToken({ ...user }) : null;
}

function keptToken(token: Record<string, unknown>): AccountToken | null {
  const { ownerId, name, picture } = token;
  if (typeof ownerId !== "string" || ownerId === "") return null;
  return {
    ownerId,
    name: typeof name === "string" ? name : null,
    picture: typeof picture === "string" ? picture : null,
  };
}
