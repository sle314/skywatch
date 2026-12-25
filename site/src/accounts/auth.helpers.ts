import { siteAddress } from "@/shared/site-url";

type Env = Readonly<Record<string, string | undefined>>;

/** Every variable accounts need: the session secret, the Google OAuth client and the list store. */
const ACCOUNT_VARIABLES = [
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "DATABASE_URL",
] as const;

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
