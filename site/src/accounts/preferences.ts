import { HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";
import { type Breaks, strictBreaks } from "@/trip/days/breaks";
import { type RowChoice, rowChoiceOf, strictRowChoice } from "@/trip/stops/row-fields";
import { HIGHLIGHTS, type Highlight } from "@/weather/highlights";

/** How an account likes the site shown; a key it never set is left to the browser's own. */
export interface Preferences {
  rowFields?: RowChoice;
  highlights?: readonly Highlight[];
  breaks?: Breaks;
}

export type PreferenceKey = keyof Preferences;

const isHighlight = (value: unknown): value is Highlight => HIGHLIGHTS.includes(value as Highlight);

/** Preferences as stored, read as this version can: unknown keys and kinds ignored, so a value a
 * newer version wrote still reads, and a part that doesn't read left out. */
export function readPreferences(value: unknown): Preferences {
  if (!isRecord(value)) return {};
  const read: Preferences = {};
  const rowFields = rowChoiceOf(value.rowFields);
  if (rowFields) read.rowFields = rowFields;
  const { highlights } = value;
  if (Array.isArray(highlights)) read.highlights = HIGHLIGHTS.filter((h) => highlights.includes(h));
  const breaks = strictBreaks(value.breaks);
  if (breaks) read.breaks = breaks;
  return read;
}

/** Highlights sent to be kept, in their own order, or null unless known kinds, each once. */
function strictHighlights(value: unknown): Highlight[] | null {
  if (!Array.isArray(value) || !value.every(isHighlight)) return null;
  if (new Set(value).size !== value.length) return null;
  return HIGHLIGHTS.filter((type) => value.includes(type));
}

/** Preferences sent to be kept: at least one known key, each exactly as this version writes it;
 * else null. */
export function checkedPreferences(value: unknown): Preferences | null {
  if (!isRecord(value)) return null;
  const { rowFields, highlights, breaks, ...rest } = value;
  if (Object.keys(rest).length > 0) return null;
  if (rowFields === undefined && highlights === undefined && breaks === undefined) return null;
  const checked: Preferences = {};
  if (rowFields !== undefined) {
    const choice = strictRowChoice(rowFields);
    if (!choice) return null;
    checked.rowFields = choice;
  }
  if (highlights !== undefined) {
    const ticked = strictHighlights(highlights);
    if (!ticked) return null;
    checked.highlights = ticked;
  }
  if (breaks !== undefined) {
    const kept = strictBreaks(breaks);
    if (!kept) return null;
    checked.breaks = kept;
  }
  return checked;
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
