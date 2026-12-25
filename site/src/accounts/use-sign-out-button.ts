import { throwIfRefused } from "@/accounts/account-menu.helpers";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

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
        console.warn("sign_out_failed", { error: message(error) });
      }
      window.location.assign("/");
    },
  };
}
