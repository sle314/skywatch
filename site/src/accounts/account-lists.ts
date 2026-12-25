import type { ListStoreError } from "@/accounts/list-store";
import type { SavedCityList } from "@/cities/list-validation";
import { HOUR_MS } from "@/shared/clock";

/** Why a list action refused, beyond the store's own reasons: a list over `MAX_LIST_CITIES`
 * places, or more calls than `ACCOUNT_LIST_LIMITS` allows. */
export type AccountListError = ListStoreError | "tooLong" | "rateLimited";

/** What every list action answers: signed out (nothing read or written), the account's lists
 * as the call left them, or why it refused. Signed in, `account` is the account's fingerprint
 * (`account-fingerprint.ts`), never the owner id. */
export type AccountListsAnswer =
  | { signedIn: false }
  | { signedIn: true; account: string; ok: true; lists: SavedCityList[] }
  | { signedIn: true; account: string; ok: false; error: AccountListError };

/** Calls one account may make per window, counted per server instance, like the route limits. */
export const ACCOUNT_LIST_LIMITS = { reads: 600, writes: 120, windowMs: HOUR_MS };
