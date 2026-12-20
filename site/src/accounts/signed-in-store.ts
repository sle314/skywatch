/** Whether the visitor is signed in, as the header's `AccountState` last said: `unknown` until
 * the header has loaded, `expired` when an account call found the session gone or turned to
 * another account (signed out here, with a note to reload). */
export type SignedIn = "unknown" | "signedIn" | "signedOut" | "expired";

export interface SignedInStore {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => SignedIn;
  getServerSnapshot: () => SignedIn;
  /** The fingerprint of the account the header showed, null unless signed in. */
  account: () => string | null;
  /** What the header rendered: the account's fingerprint, or null for no one. An `expired`
   * session stays expired until the page is loaded again; a different account than the one
   * published before expires it too. */
  publish: (account: string | null) => void;
  /** An account call answered signed out, or for another account: the session this page
   * showed ended while it was open. */
  expire: () => void;
}

export function createSignedInStore(): SignedInStore {
  const listeners = new Set<() => void>();
  let state: SignedIn = "unknown";
  let account: string | null = null;
  const set = (next: SignedIn) => {
    if (next !== "signedIn") account = null;
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    getSnapshot: () => state,
    getServerSnapshot: () => "unknown",
    account: () => account,
    publish(next) {
      if (state === "expired") return;
      // Another account than the one this page has shown: what it has on screen is the first
      // one's, so it stops as for an expired session rather than writing into the second.
      if (next !== null && account !== null && next !== account) set("expired");
      else if (next === null) set("signedOut");
      else {
        account = next;
        set("signedIn");
      }
    },
    expire: () => set("expired"),
  };
}

export const signedInStore = createSignedInStore();
