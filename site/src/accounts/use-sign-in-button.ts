import { failedSignInAddress, signInUrls, throwIfRefused } from "@/accounts/account-menu.helpers";
import { markSignInTab } from "@/accounts/sign-in-tab";
import { tabStorage } from "@/shared/page-storage";
import { loadTrip } from "@/trip/trip-storage";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Leaves for Google's sign-in, coming back to this page. Marks the tab with its trip first,
 * which the route draft sync then sends to the account on the way back if it is unchanged
 * (`draft-sync.ts`): it was planned signed out to be kept. A start that fails shows the notice. */
export function useSignInButton() {
  return {
    signIn: async () => {
      markSignInTab(loadTrip(tabStorage()));
      const urls = signInUrls(window.location.href);
      try {
        // Loaded on press, so pages carry no sign-in client for a button most never press.
        const { authClient } = await import("@/accounts/auth-client");
        throwIfRefused(await authClient.signIn.social({ provider: "google", ...urls }));
      } catch (error) {
        console.warn("sign_in_start_failed", { error: message(error) });
        window.history.replaceState(null, "", failedSignInAddress(window.location.href));
      }
    },
  };
}
