import { signOut } from "next-auth/react";

/** `signOut` posts to /api/auth/signout with Auth.js's CSRF token, then sets
 * `window.location.href`: a full load, which drops every page kept alive in the background. */
export function useSignOutButton() {
  return {
    signOut: () => {
      signOut({ redirectTo: "/" }).catch((error: unknown) => {
        console.warn("sign_out_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    },
  };
}
