/** Every variable accounts need: Auth.js's secret, the Google OAuth client and the list store. */
const ACCOUNT_VARIABLES = [
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "DATABASE_URL",
] as const;

/** A session lasts 30 days from signing in, never extended. */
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
  /** Seconds since 1970, when the person signed in. */
  signedInAt: number;
};

/** What `auth()` and `/api/auth/session` answer for a signed-in person. */
export type AccountSession = {
  user: { id: string; name: string | null; image: string | null };
  expires: string;
};

type TokenIn = Record<string, unknown> & { name?: string | null; picture?: string | null };

/** Auth.js's `jwt` callback: on sign-in (`account` given) the token is built from the account,
 * later calls keep it until 30 days after sign-in. Answering null ends the session. */
export function accountToken(
  {
    token,
    account,
  }: {
    token: TokenIn;
    account?: { provider: string; providerAccountId: string } | null;
  },
  now = Date.now(),
): AccountToken | null {
  const nowSeconds = Math.floor(now / 1000);
  if (account) {
    // Not `token.sub`: without a database adapter Auth.js fills it with a new random id at
    // every sign-in, so lists saved under it would be lost at the next one.
    return {
      ownerId: ownerId(account),
      name: token.name ?? null,
      picture: token.picture ?? null,
      signedInAt: nowSeconds,
    };
  }
  const kept = keptToken(token);
  // Auth.js re-signs the cookie with a fresh expiry whenever `/api/auth/session` is asked, so
  // the 30 days are counted from `signedInAt` here.
  return kept && nowSeconds < kept.signedInAt + SESSION_SECONDS ? kept : null;
}

/** Auth.js's `session` callback. The answer must carry `user`: `auth()` returns `{ user: token,
 * ...answer }`, so leaving it out would hand the raw token to the caller. */
export function accountSession({ token }: { token: Record<string, unknown> }): AccountSession {
  const kept = keptToken(token);
  // `accountToken` runs first on the same request and ends a session without an owner, so
  // this is never reached; throwing makes Auth.js answer no session rather than a partial one.
  if (!kept) throw new Error("session_token_unreadable");
  return {
    user: { id: kept.ownerId, name: kept.name, image: kept.picture },
    expires: new Date((kept.signedInAt + SESSION_SECONDS) * 1000).toISOString(),
  };
}

function keptToken(token: Record<string, unknown>): AccountToken | null {
  const { ownerId, name, picture, signedInAt } = token;
  if (typeof ownerId !== "string" || ownerId === "") return null;
  if (typeof signedInAt !== "number" || !Number.isFinite(signedInAt)) return null;
  return {
    ownerId,
    name: typeof name === "string" ? name : null,
    picture: typeof picture === "string" ? picture : null,
    signedInAt,
  };
}
