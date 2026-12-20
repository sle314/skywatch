import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ownerFingerprint } from "@/accounts/account-fingerprint";
import { auth } from "@/accounts/auth";
import { accountsEnabled, sessionToken } from "@/accounts/auth.helpers";

/** The signed-in person, with their account's fingerprint, the one tag of them the browser may get. */
export type SessionUser = { name: string | null; image: string | null; account: string };
export type AccountState = { enabled: false } | { enabled: true; user: SessionUser | null };

/** Whether accounts are on and, if so, who is signed in. Checked before `auth()`, which fails
 * without `AUTH_SECRET`. */
export async function accountState(): Promise<AccountState> {
  if (!accountsEnabled(process.env)) return { enabled: false };
  const token = await signedInToken();
  return {
    enabled: true,
    user: token
      ? { name: token.name, image: token.picture, account: ownerFingerprint(token.ownerId) }
      : null,
  };
}

/** The signed-in person's owner id, or null when signed out or accounts are off. */
export async function currentOwner(): Promise<string | null> {
  if (!accountsEnabled(process.env)) return null;
  return (await signedInToken())?.ownerId ?? null;
}

const signedInToken = async () => sessionToken(await sessionOrNull());

/** `auth()` throws on a request it can't build a URL from (a malformed `X-Forwarded-Host`, say);
 * that counts as signed out, so the page or action asking fails closed instead of erroring. */
async function sessionOrNull() {
  try {
    return await auth();
  } catch (error) {
    unstable_rethrow(error);
    console.warn("session_read_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
