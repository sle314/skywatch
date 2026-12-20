import "server-only";
import { unstable_rethrow } from "next/navigation";
import { auth } from "@/accounts/auth";
import { type AccountSession, accountsEnabled } from "@/accounts/auth.helpers";

export type SessionUser = AccountSession["user"];
export type AccountState = { enabled: false } | { enabled: true; user: SessionUser | null };

/** Whether accounts are on and, if so, who is signed in. Checked before `auth()`, which fails
 * without `AUTH_SECRET`. */
export async function accountState(): Promise<AccountState> {
  if (!accountsEnabled(process.env)) return { enabled: false };
  const user = (await sessionOrNull())?.user;
  return {
    enabled: true,
    user: user?.id ? { id: user.id, name: user.name ?? null, image: user.image ?? null } : null,
  };
}

/** The signed-in person's owner id, or null when signed out or accounts are off. */
export async function currentOwner(): Promise<string | null> {
  const state = await accountState();
  return state.enabled ? (state.user?.id ?? null) : null;
}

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
