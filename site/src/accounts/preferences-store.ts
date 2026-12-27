import type { Preferences } from "@/accounts/preferences";

/** A store's answer: the account's preferences as the call left them ({} for none), or that it
 * couldn't be reached. */
export type PreferencesResult =
  { ok: true; preferences: Preferences } | { ok: false; error: "unavailable" };

/** Where each account's preferences are kept, every call scoped to `owner`. */
export interface PreferencesStore {
  get(owner: string): Promise<PreferencesResult>;
  /** Keeps each key of `preferences` (checked by `checkedPreferences`) over the stored ones,
   * leaving the keys it doesn't name; the last write of a key wins. */
  save(owner: string, preferences: Preferences): Promise<PreferencesResult>;
}
