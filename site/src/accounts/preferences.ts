import { HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";
import { type RowChoice, rowChoiceOf, strictRowChoice } from "@/trip/stops/row-fields";

/** How an account likes the site shown; a key it never set is left to the browser's own. */
export interface Preferences {
  rowFields?: RowChoice;
}

/** Preferences as stored, read as this version can: unknown keys ignored, so a value a newer
 * version wrote still reads, and a part that doesn't read left out. */
export function readPreferences(value: unknown): Preferences {
  if (!isRecord(value)) return {};
  const rowFields = rowChoiceOf(value.rowFields);
  return rowFields ? { rowFields } : {};
}

/** Preferences sent to be kept, or null unless exactly as this version writes them. */
export function checkedPreferences(value: unknown): Preferences | null {
  if (!isRecord(value)) return null;
  const { rowFields, ...rest } = value;
  if (Object.keys(rest).length > 0 || rowFields === undefined) return null;
  const choice = strictRowChoice(rowFields);
  return choice ? { rowFields: choice } : null;
}

/** Why a preferences action refused. */
export type PreferencesError = "invalid" | "unavailable" | "rateLimited";

/** What every preferences action answers: signed out (nothing read or written), the account's
 * preferences as the call left them, or why it refused. Signed in, `account` is the account's
 * fingerprint, never the owner id. */
export type PreferencesAnswer =
  | { signedIn: false }
  | { signedIn: true; account: string; ok: true; preferences: Preferences }
  | { signedIn: true; account: string; ok: false; error: PreferencesError };

/** Calls one account may make per window, counted per server instance, apart from the others'. */
export const PREFERENCES_LIMITS = { reads: 300, writes: 300, windowMs: HOUR_MS };
