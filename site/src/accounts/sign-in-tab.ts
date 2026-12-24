import { tabStorage } from "@/shared/page-storage";

const SIGN_IN_TAB_KEY = "weather-sign-in-tab";

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Marks this tab as the one Sign in was pressed from, with the kept `trip` it showed then;
 * `sessionStorage` keeps it through the trip to Google and back. */
export function markSignInTab(
  trip: string | null,
  storage: TabStorage | null = tabStorage(),
): void {
  try {
    if (trip === null) storage?.removeItem(SIGN_IN_TAB_KEY);
    else storage?.setItem(SIGN_IN_TAB_KEY, trip);
  } catch (error) {
    console.warn("sign_in_tab_failed", { error: message(error) });
  }
}

/** The kept trip this tab showed when Sign in was pressed from it, or null; forgets it. */
export function takeSignInTab(storage: TabStorage | null): string | null {
  if (!storage) return null;
  try {
    const trip = storage.getItem(SIGN_IN_TAB_KEY);
    storage.removeItem(SIGN_IN_TAB_KEY);
    return trip;
  } catch (error) {
    console.warn("sign_in_tab_failed", { error: message(error) });
    return null;
  }
}
