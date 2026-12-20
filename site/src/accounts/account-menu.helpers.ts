import type { AccountState } from "@/accounts/session";
import type { Translate } from "@/i18n";

export type AccountMenuView =
  | { shown: false }
  | { shown: true; user: null }
  | { shown: true; user: { name: string; image: string | null } };

/** What the header shows: nothing with accounts off, else sign-in or the signed-in person. */
export function accountMenuView(state: AccountState, t: Translate<"signedIn">): AccountMenuView {
  if (!state.enabled) return { shown: false };
  if (!state.user) return { shown: true, user: null };
  return {
    shown: true,
    user: { name: state.user.name || t("signedIn"), image: state.user.image || null },
  };
}
