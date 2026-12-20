import type { AccountState } from "@/accounts/session";
import type { Translate } from "@/i18n";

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
