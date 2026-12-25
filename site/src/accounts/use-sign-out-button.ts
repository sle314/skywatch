import { throwIfRefused } from "@/accounts/account-menu.helpers";
import { errorMessage } from "@/shared/error-message";

/** Signs out, then loads the start page whatever happened: a full load drops every page kept
 * alive in the background, and a failed sign-out then shows the person still signed in. */
export function useSignOutButton() {
  return {
    signOut: async () => {
      try {
        // Loaded on press, so pages carry no sign-in client for a button most never press.
        const { authClient } = await import("@/accounts/auth-client");
        throwIfRefused(await authClient.signOut());
      } catch (error) {
        console.warn("sign_out_failed", { error: errorMessage(error) });
      }
      window.location.assign("/");
    },
  };
}
