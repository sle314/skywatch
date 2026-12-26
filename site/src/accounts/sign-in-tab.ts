import { type KeyStorage, tabStorage } from "@/shared/page-storage";
import { asText, storedValue } from "@/shared/stored-value";

const signInTab = storedValue<string>({
  key: "weather-sign-in-tab",
  ...asText,
  isValue: (trip): trip is string => typeof trip === "string",
  logEvents: { readFailed: "sign_in_tab_failed", saveFailed: "sign_in_tab_failed" },
});

/** Marks this tab as the one Sign in was pressed from, with the kept `trip` it showed then;
 * `sessionStorage` keeps it through the trip to Google and back. */
export function markSignInTab(
  trip: string | null,
  storage: KeyStorage | null = tabStorage(),
): void {
  signInTab.save(storage, trip);
}

/** The kept trip this tab showed when Sign in was pressed from it, or null; forgets it. */
export function takeSignInTab(storage: KeyStorage | null): string | null {
  const trip = signInTab.load(storage);
  signInTab.save(storage, null);
  return trip;
}
