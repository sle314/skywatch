import { useEffect } from "react";
import { signedInStore } from "@/accounts/signed-in-store";
import { listSource } from "@/cities/list-source";
import { errorMessage } from "@/shared/error-message";

/** Publishes what the server rendered, so browser-side code knows where lists are kept, and moves
 * the lists held in this browser for a signed-in account into it. */
export function useAccountState(account: string | null) {
  useEffect(() => {
    signedInStore.publish(account);
    listSource.moveHeldOnLoad().catch((error: unknown) => {
      console.warn("held_lists_move_failed", {
        error: errorMessage(error),
      });
    });
  }, [account]);
}
