import "server-only";
import { accountSettings } from "@/accounts/auth.helpers";
import { type Auth, createAuth } from "@/accounts/create-auth";

let site: Auth | null | undefined;

/** The site's sign-in, built on first use, or null when accounts are off. */
export function siteAuth(): Auth | null {
  if (site === undefined) {
    const settings = accountSettings(process.env);
    site = settings ? createAuth(settings) : null;
  }
  return site;
}
