import { markSignInTab } from "@/accounts/sign-in-tab";
import { tabStorage } from "@/shared/page-storage";
import { loadTrip } from "@/trip/trip-storage";

/** Marks the tab Sign in is pressed from with its trip, which the route draft sync then sends to
 * the account on the way back if it is unchanged (`draft-sync.ts`): it was planned signed out to
 * be kept. */
export function useSignInButton() {
  return { markTab: () => markSignInTab(loadTrip(tabStorage())) };
}
