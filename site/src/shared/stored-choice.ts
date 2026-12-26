import { errorMessage } from "@/shared/error-message";
import { pageStorage } from "@/shared/page-storage";

export type ChoiceStorage = Pick<Storage, "getItem" | "setItem">;

export type ChoiceEvents = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** A choice this browser keeps in `localStorage`, for `useSyncExternalStore`. */
export interface StoredChoice<T> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (value: T) => void;
  /** Calls `onChange` with the choice whenever another tab changed it, and answers the call that
   * stops it. */
  onOutsideChange: (onChange: (value: T) => void) => () => void;
}

export interface StoredChoiceOptions<T> {
  key: string;
  /** Reads stored text, answering `empty` for nothing stored or text it can't read. */
  parse: (text: string | null) => T;
  /** The text stored for a value; two values with the same text are the same choice. */
  format: (value: T) => string;
  /** One constant: React compares snapshots by identity and re-renders on every new one. */
  empty: T;
  /** The event names logged when storage refuses a read or a write. */
  logEvents: { readFailed: string; saveFailed: string };
  /** `pageStorage` unless a test hands in its own. */
  storage?: () => ChoiceStorage | null;
  /** Where another tab's `storage` events arrive: the window, or null on the server. */
  events?: ChoiceEvents | null;
}

/** A store holding its own copy of the choice: a write storage refuses still changes the copy,
 * so the choice works for the page with storage blocked or full. */
export function createStoredChoice<T>({
  key,
  parse,
  format,
  empty,
  logEvents,
  storage = pageStorage,
  events = typeof window === "undefined" ? null : window,
}: StoredChoiceOptions<T>): StoredChoice<T> {
  const listeners = new Set<() => void>();
  const outsideListeners = new Set<(value: T) => void>();
  let loaded = false;
  // The stored text the copy was read from or written as, so a `storage` event that leaves it
  // unchanged keeps the same value.
  let stored: string | null = null;
  let current = empty;

  /** Re-reads storage; true when the choice changed. */
  const load = (): boolean => {
    let text: string | null;
    try {
      text = storage()?.getItem(key) ?? null;
    } catch (error) {
      console.warn(logEvents.readFailed, { error: errorMessage(error) });
      loaded = true;
      return false;
    }
    if (loaded && text === stored) return false;
    loaded = true;
    stored = text;
    const next = parse(text);
    if (format(next) === format(current)) return false;
    current = next;
    return true;
  };

  const notify = () => {
    for (const listener of listeners) listener();
  };
  const reload = () => {
    if (!load()) return;
    for (const listener of outsideListeners) listener(current);
    notify();
  };

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      if (listeners.size === 1) {
        events?.addEventListener("storage", reload);
        // No page listened while every one was hidden, so another tab may have changed it.
        if (loaded) reload();
      }
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) events?.removeEventListener("storage", reload);
      };
    },
    getSnapshot() {
      if (!loaded) load();
      return current;
    },
    getServerSnapshot: () => empty,
    set(value) {
      // Read first, so a refused write still leaves `stored` holding what storage does, and the
      // next reload keeps this value rather than putting the stored one back.
      if (!loaded) load();
      const text = format(value);
      if (text === format(current)) return;
      current = parse(text);
      try {
        const target = storage();
        if (target) {
          target.setItem(key, text);
          stored = text;
        }
      } catch (error) {
        console.warn(logEvents.saveFailed, { error: errorMessage(error) });
      }
      notify();
    },
    onOutsideChange(onChange) {
      outsideListeners.add(onChange);
      return () => {
        outsideListeners.delete(onChange);
      };
    },
  };
}
