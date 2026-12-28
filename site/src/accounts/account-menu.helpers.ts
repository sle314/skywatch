import type { AccountState } from "@/accounts/session";
import { SIGN_IN_FAILED, withoutSignInError } from "@/accounts/sign-in-error-notice.helpers";
import type { Translate } from "@/i18n";
import { TRIP_PARAMS } from "@/trip/address/trip-url";

/** What the header shows (nothing with accounts off, else sign-in or the signed-in person), and
 * what it hands the browser: the signed-in account's fingerprint, null whenever no one is. */
export type AccountMenuView =
  | { shown: false; account: null }
  | { shown: true; account: null; user: null }
  | { shown: true; account: string; user: { name: string; image: string | null } };

export function accountMenuView(state: AccountState, t: Translate<"signedIn">): AccountMenuView {
  if (!state.enabled) return { shown: false, account: null };
  if (!state.user) return { shown: true, account: null, user: null };
  return {
    shown: true,
    account: state.user.account,
    user: { name: state.user.name || t("signedIn"), image: state.user.image || null },
  };
}

const addressOf = (url: URL) => `${url.pathname}${url.search}${url.hash}`;

/** This page marked as a failed sign-in, any old sign-in error dropped. */
export function failedSignInAddress(href: string): string {
  return markedFailed(withoutSignInError(href), href);
}

function markedFailed(path: string, base: string): string {
  const failed = new URL(path, base);
  failed.searchParams.set(SIGN_IN_FAILED, "1");
  return addressOf(failed);
}

/** Better Auth's sign-in cookie holds both return addresses, encrypted: about 650 bytes plus 4 per
 * character of this one, so this keeps it well under browsers' 4 KB cap. */
const MAX_CALLBACK_WITH_TRIP = 700;

/** Where Google's sign-in comes back to: this page without any old sign-in error, and the same
 * page marked as failed when it doesn't work out. A trip too long for Better Auth's cookie is
 * left out, and comes back from the tab's storage instead. */
export function signInUrls(href: string): { callbackURL: string; errorCallbackURL: string } {
  const url = new URL(withoutSignInError(href), href);
  if (addressOf(url).length > MAX_CALLBACK_WITH_TRIP) {
    for (const key of TRIP_PARAMS) url.searchParams.delete(key);
  }
  const callbackURL = addressOf(url);
  return { callbackURL, errorCallbackURL: markedFailed(callbackURL, href) };
}

/** Throws Better Auth's answered error, so a refusal (wrong address, too many tries) is handled
 * like a network failure. */
export function throwIfRefused({ error }: { error: { message?: string; status: number } | null }) {
  if (error) throw new Error(error.message ?? String(error.status));
}
