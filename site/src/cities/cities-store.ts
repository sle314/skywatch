import { CITIES_KEY, type CityStorage, storedTrip } from "@/cities/city-lists";
import { tripOf, type WorkingTrip } from "@/cities/working-trip";
import { pageStorage } from "@/shared/page-storage";

/** The working trip, shared by every page that shows it, for `useSyncExternalStore`. */
export interface CitiesStore {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => WorkingTrip;
  getServerSnapshot: () => WorkingTrip;
  set: (trip: WorkingTrip) => void;
}

// One constant object: React compares snapshots by identity and re-renders on every new one.
const NONE: WorkingTrip = { cities: [] };

function tripFromText(text: string | null): WorkingTrip {
  const { cities, start, list } = storedTrip(text);
  return tripOf(cities, start, list);
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A store holding its own copy of the trip. Storage is read at start and when another tab
 * changes it, and written on every change, but a write it refuses still changes the copy, so
 * the page keeps working with storage blocked or full. */
export function createCitiesStore(
  storage: () => CityStorage | null,
  events: Pick<EventTarget, "addEventListener" | "removeEventListener"> | null,
): CitiesStore {
  const listeners = new Set<() => void>();
  let loaded = false;
  // The stored text the copy was read from or written as, so a `storage` event that leaves it
  // unchanged (another key, or the same text) keeps the same trip.
  let stored: string | null = null;
  let trip = NONE;

  /** Re-reads storage; true when the trip changed. */
  const load = (): boolean => {
    let text: string | null;
    try {
      text = storage()?.getItem(CITIES_KEY) ?? null;
    } catch (error) {
      console.warn("cities_read_failed", { error: message(error) });
      loaded = true;
      return false;
    }
    if (loaded && text === stored) return false;
    loaded = true;
    stored = text;
    trip = tripFromText(text);
    return true;
  };

  const notify = () => {
    for (const listener of listeners) listener();
  };
  const reload = () => {
    if (load()) notify();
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
      return trip;
    },
    getServerSnapshot: () => NONE,
    set(next) {
      // Read first, so a refused write still leaves `stored` holding what storage does, and the
      // next reload keeps this trip rather than putting the stored one back.
      if (!loaded) load();
      if (next === trip) return;
      trip = next;
      try {
        const target = storage();
        if (target) {
          const text = JSON.stringify(next);
          target.setItem(CITIES_KEY, text);
          stored = text;
        }
      } catch (error) {
        console.warn("cities_save_failed", { error: message(error) });
      }
      notify();
    },
  };
}

export const citiesStore = createCitiesStore(
  pageStorage,
  typeof window === "undefined" ? null : window,
);
