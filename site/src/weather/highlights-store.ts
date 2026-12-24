import { pageStorage } from "@/shared/page-storage";
import { HIGHLIGHTS, type Highlight, highlightsParam, parseHighlights } from "@/weather/highlights";

const HIGHLIGHTS_KEY = "weather-highlights";

type HighlightStorage = Pick<Storage, "getItem" | "setItem">;

/** The weather ticked to highlight along a route, this browser's own, for
 * `useSyncExternalStore`. */
export interface HighlightsStore {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => readonly Highlight[];
  getServerSnapshot: () => readonly Highlight[];
  toggle: (type: Highlight) => void;
  set: (list: readonly Highlight[]) => void;
  /** Calls `onChange` with the ticks whenever another tab changed them, and answers the call that
   * stops it. */
  onOutsideChange: (onChange: (ticked: readonly Highlight[]) => void) => () => void;
}

// One constant list: React compares snapshots by identity and re-renders on every new one.
const NONE: readonly Highlight[] = [];

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A store holding its own copy of the ticks, read and written as `createCitiesStore` does its
 * trip: a write storage refuses still changes the copy, so ticking works with storage blocked. */
export function createHighlightsStore(
  storage: () => HighlightStorage | null,
  events: Pick<EventTarget, "addEventListener" | "removeEventListener"> | null,
): HighlightsStore {
  const listeners = new Set<() => void>();
  const outsideListeners = new Set<(ticked: readonly Highlight[]) => void>();
  let loaded = false;
  // The stored text the copy was read from or written as, so a `storage` event that leaves it
  // unchanged keeps the same list.
  let stored: string | null = null;
  let ticked = NONE;

  /** Re-reads storage; true when the list changed. */
  const load = (): boolean => {
    let text: string | null;
    try {
      text = storage()?.getItem(HIGHLIGHTS_KEY) ?? null;
    } catch (error) {
      console.warn("highlights_read_failed", { error: message(error) });
      loaded = true;
      return false;
    }
    if (loaded && text === stored) return false;
    loaded = true;
    stored = text;
    const next = parseHighlights(text);
    if (highlightsParam(next) === highlightsParam(ticked)) return false;
    ticked = next;
    return true;
  };

  const notify = () => {
    for (const listener of listeners) listener();
  };
  const reload = () => {
    if (!load()) return;
    for (const listener of outsideListeners) listener(ticked);
    notify();
  };

  const set = (list: readonly Highlight[]) => {
    // Read first, so a refused write still leaves `stored` holding what storage does, and the
    // next reload keeps this list rather than putting the stored one back.
    if (!loaded) load();
    const text = highlightsParam(list);
    if (text === highlightsParam(ticked)) return;
    ticked = parseHighlights(text);
    try {
      const target = storage();
      if (target) {
        target.setItem(HIGHLIGHTS_KEY, text);
        stored = text;
      }
    } catch (error) {
      console.warn("highlights_save_failed", { error: message(error) });
    }
    notify();
  };

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      if (listeners.size === 1) {
        events?.addEventListener("storage", reload);
        // No page listened while every one was hidden, so another tab may have changed them.
        if (loaded) reload();
      }
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) events?.removeEventListener("storage", reload);
      };
    },
    getSnapshot() {
      if (!loaded) load();
      return ticked;
    },
    getServerSnapshot: () => NONE,
    toggle(type) {
      if (!loaded) load();
      set(
        ticked.includes(type)
          ? ticked.filter((each) => each !== type)
          : HIGHLIGHTS.filter((each) => each === type || ticked.includes(each)),
      );
    },
    set,
    onOutsideChange(onChange) {
      outsideListeners.add(onChange);
      return () => {
        outsideListeners.delete(onChange);
      };
    },
  };
}

export const highlightsStore = createHighlightsStore(
  pageStorage,
  typeof window === "undefined" ? null : window,
);
