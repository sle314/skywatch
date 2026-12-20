"use client";

import { useAccountState } from "@/accounts/use-account-state";

/** Tells the browser which account is signed in (its fingerprint, null for none); shows nothing. */
export function AccountState({ account }: { account: string | null }) {
  useAccountState(account);
  return null;
}
