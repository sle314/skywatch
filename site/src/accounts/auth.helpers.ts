/** Every variable accounts need: Auth.js's secret, the Google OAuth client and the list store. */
const ACCOUNT_VARIABLES = [
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "DATABASE_URL",
] as const;

/** A session lasts 30 days from the last visit: each visit renews it (`session-refresh.ts`). */
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

/** Whether sign-in is offered: all four variables set, an empty one counting as unset. */
export function accountsEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return ACCOUNT_VARIABLES.every((name) => Boolean(env[name]));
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
