// Plain Node runs this file through `db/logins.ts`: no `@/` imports (see migrations.ts).
import { type LoginPasswords, MIGRATOR, SITE } from "./logins.ts";

/** The addresses `pnpm db:logins` reads: the owner's, and the two logins' to set up. */
export interface LoginUrls {
  admin: string | undefined;
  migrator: string | undefined;
  site: string | undefined;
}

/** Shorter passwords are refused before Neon's own check (60 bits of entropy) would. */
export const MIN_PASSWORD_LENGTH = 16;

/** Why the addresses can't set up the logins; never carries an address or a password. */
export type LoginUrlsProblem =
  | { problem: "missing"; variable: string }
  | { problem: "unreadable"; variable: string }
  | { problem: "wrongUser"; variable: string; expected: string }
  | { problem: "shortPassword"; variable: string }
  | { problem: "samePassword" }
  | { problem: "adminIsLogin" }
  | { problem: "otherDatabase"; variable: string };

interface Address {
  user: string;
  password: string;
  server: string;
  database: string;
}

/** Neon's pooled host is its direct one with `-pooler` after the endpoint id: the same server. */
const directHost = (host: string) => host.replace(/^([^.]+)-pooler(?=\.|$)/, "$1");

function address(url: string): Address | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") return null;
    return {
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      server: `${directHost(parsed.hostname)}:${parsed.port || "5432"}`,
      database: decodeURIComponent(parsed.pathname.slice(1)),
    };
  } catch {
    // A URL's own error carries the whole address, password included.
    return null;
  }
}

/**
 * The two logins' passwords, from addresses that each name its login and the admin's server
 * and database, or the first problem found.
 */
export function loginPasswords(urls: LoginUrls): LoginPasswords | LoginUrlsProblem {
  const named = [
    { variable: "DATABASE_ADMIN_URL", url: urls.admin, expected: null },
    { variable: "MIGRATE_DATABASE_URL", url: urls.migrator, expected: MIGRATOR },
    { variable: "DATABASE_URL", url: urls.site, expected: SITE },
  ];
  const read: Address[] = [];
  for (const { variable, url, expected } of named) {
    if (!url) return { problem: "missing", variable };
    const found = address(url);
    if (!found?.user) return { problem: "unreadable", variable };
    if (expected && found.user !== expected) return { problem: "wrongUser", variable, expected };
    if (expected && found.password.length < MIN_PASSWORD_LENGTH) {
      return { problem: "shortPassword", variable };
    }
    read.push(found);
  }
  const [admin, migrator, site] = read as [Address, Address, Address];
  if (admin.user === MIGRATOR || admin.user === SITE) return { problem: "adminIsLogin" };
  // An address left pointing elsewhere would send its password to another server.
  for (const [variable, login] of [
    ["MIGRATE_DATABASE_URL", migrator],
    ["DATABASE_URL", site],
  ] as const) {
    if (login.server !== admin.server || login.database !== admin.database) {
      return { problem: "otherDatabase", variable };
    }
  }
  if (migrator.password === site.password) return { problem: "samePassword" };
  return { migrator: migrator.password, site: site.password };
}

/**
 * What an error about `url` could quote of its secret: the whole address and its password,
 * as written and decoded, longest first. Unparsable, the address alone.
 */
export function connectionSecrets(url: string): string[] {
  let password = "";
  try {
    password = new URL(url).password;
  } catch {
    return [url];
  }
  let decoded = password;
  try {
    decoded = decodeURIComponent(password);
  } catch {
    // A malformed escape: the password as written is all an error could quote.
  }
  return [...new Set([url, password, decoded])].filter(Boolean).sort((a, b) => b.length - a.length);
}

/** `message` with every one of `secrets` in it replaced, longest first. */
export function redacted(message: string, secrets: string[]): string {
  const longestFirst = secrets.filter(Boolean).sort((a, b) => b.length - a.length);
  return longestFirst.reduce((text, secret) => text.replaceAll(secret, "[redacted]"), message);
}
