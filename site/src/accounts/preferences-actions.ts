"use server";

// Every export here is a public POST endpoint: each one checks the session itself, takes its
// arguments as `unknown` and answers a typed result, never a thrown error.

import { ANY_ACCOUNT, ownerActions, ownerLimiters } from "@/accounts/owner-action";
import {
  checkedPreferences,
  PREFERENCES_LIMITS,
  type PreferencesAnswer,
  type PreferencesError,
  readPreferences,
} from "@/accounts/preferences";
import type { PreferencesResult } from "@/accounts/preferences-store";
import { serverPreferencesStore } from "@/accounts/server-preferences-store";

type Outcome = PreferencesResult | { ok: false; error: PreferencesError };

const refused = (error: PreferencesError): Outcome => ({ ok: false, error });

const { asOwner } = ownerActions({
  store: serverPreferencesStore,
  limiters: ownerLimiters(PREFERENCES_LIMITS),
  events: {
    rateLimited: "account_preferences_rate_limited",
    storeMissing: "account_preferences_store_missing",
    failed: "account_preferences_action_failed",
  },
  answer: (account, outcome: Outcome): PreferencesAnswer =>
    outcome.ok
      ? { signedIn: true, account, ok: true, preferences: readPreferences(outcome.preferences) }
      : { signedIn: true, account, ok: false, error: outcome.error },
  refused,
});

/** The signed-in person's preferences, {} for none. */
export async function accountPreferences(): Promise<PreferencesAnswer> {
  return asOwner("read", "reads", ANY_ACCOUNT, (store, owner) => store.get(owner));
}

/** Keeps `preferences` (each key over the stored one) for the account the page shows. */
export async function saveAccountPreferences(
  preferences: unknown,
  account: unknown,
): Promise<PreferencesAnswer> {
  return asOwner("save", "writes", account, async (store, owner) => {
    const checked = checkedPreferences(preferences);
    return checked ? store.save(owner, checked) : refused("invalid");
  });
}
