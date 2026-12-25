import "server-only";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { ownerFingerprint } from "@/accounts/account-fingerprint";
import { siteAuth } from "@/accounts/auth";
import type { Auth } from "@/accounts/create-auth";
import { errorMessage } from "@/shared/error-message";

/** The signed-in person, with their account's fingerprint, the one tag of them the browser may get. */
export type SessionUser = { name: string | null; image: string | null; account: string };
export type AccountState = { enabled: false } | { enabled: true; user: SessionUser | null };

type SignedInUser = { owner: string; name: string | null; image: string | null };

/** Whether accounts are on and, if so, who is signed in. */
export async function accountState(): Promise<AccountState> {
  const auth = siteAuth();
  if (!auth) return { enabled: false };
  const user = await signedInUser(auth);
  return {
    enabled: true,
    user: user
      ? { name: user.name, image: user.image, account: ownerFingerprint(user.owner) }
      : null,
  };
}

/** The signed-in person's owner id, or null when signed out or accounts are off. */
export async function currentOwner(): Promise<string | null> {
  const auth = siteAuth();
  if (!auth) return null;
  return (await signedInUser(auth))?.owner ?? null;
}

/** A session that can't be read counts as signed out, so the page or action asking fails closed
 * instead of erroring. */
async function signedInUser(auth: Auth): Promise<SignedInUser | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const user = session?.user;
    if (typeof user?.owner !== "string" || user.owner === "") return null;
    return { owner: user.owner, name: user.name || null, image: user.image ?? null };
  } catch (error) {
    unstable_rethrow(error);
    console.warn("session_read_failed", {
      error: errorMessage(error),
    });
    return null;
  }
}
