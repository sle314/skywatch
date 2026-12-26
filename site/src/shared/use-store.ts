import { useSyncExternalStore } from "react";

/** A store React can follow: what it holds now, in the browser and on the server. */
export interface ExternalStore<T> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
}

/** What `store` holds, re-rendering whenever it changes. */
export function useStore<T>(store: ExternalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}
