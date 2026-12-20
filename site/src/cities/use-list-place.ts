import { useEffect, useState, useSyncExternalStore } from "react";
import { signedInStore } from "@/accounts/signed-in-store";
import { listPlace } from "@/cities/list-source";
import { PLACE_CHECK_MS } from "@/cities/saved-lists.helpers";

/** Where saved lists are kept, as the header last said (`unknown` until it has), and in which
 * account; whether a session was found expired since; and whether the header has taken longer
 * than `PLACE_CHECK_MS`. */
export function useListPlace() {
  const signedIn = useSyncExternalStore(
    signedInStore.subscribe,
    signedInStore.getSnapshot,
    signedInStore.getServerSnapshot,
  );
  const [checkTimedOut, setCheckTimedOut] = useState(false);
  useEffect(() => {
    if (signedIn !== "unknown") return;
    const timer = setTimeout(() => setCheckTimedOut(true), PLACE_CHECK_MS);
    return () => clearTimeout(timer);
  }, [signedIn]);
  return {
    place: listPlace(signedIn),
    // Read beside the snapshot: the account never changes without the state changing too.
    account: signedInStore.account(),
    expired: signedIn === "expired",
    checkTimedOut,
  };
}
