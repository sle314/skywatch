import { useEffect } from "react";
import { refreshSession } from "@/accounts/session-refresh";
import { signedInStore } from "@/accounts/signed-in-store";
import { listSource } from "@/cities/list-source";

/** Publishes what the server rendered, so browser-side code knows where lists are kept, renews a
 * signed-in session and moves the lists held in this browser for it into the account. */
export function useAccountState(account: string | null) {
  useEffect(() => {
    signedInStore.publish(account);
    refreshSession(account);
    listSource.moveHeldOnLoad().catch((error: unknown) => {
      console.warn("held_lists_move_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }, [account]);
}
