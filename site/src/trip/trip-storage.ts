import type { LatLon } from "@/routing/types";
import {
  holdsTrip,
  parseTrip,
  restoredQuery,
  routePoints,
  type TripSettings,
  tripQuery,
} from "@/trip/trip-url";

/** The parts of `localStorage` used here, so tests can hand in a fake. */
export type TripStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Where the trip is kept: per tab, so two tabs each get their own back, and per browser, for a
 * new tab or visit. */
export type TripStores = { tab: TripStorage | null; browser: TripStorage | null };

const TRIP_KEY = "weather-trip";
const PLACE_PARAMS = ["from", "via", "to"] as const;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The trip last shown, as its address query, or null when there is none to read. */
export function loadTrip(storage: TripStorage | null): string | null {
  if (!storage) return null;
  try {
    const query = storage.getItem(TRIP_KEY);
    if (query === null) return null;
    if (holdsTrip(parseTrip(new URLSearchParams(query)))) return query;
    console.warn("stored_value_unreadable", { key: TRIP_KEY });
    return null;
  } catch (error) {
    console.warn("trip_load_failed", { error: message(error) });
    return null;
  }
}

/** Keeps the trip's address query; a browser that refuses only loses it for the next visit. */
export function saveTrip(stores: TripStores, query: string): void {
  for (const storage of [stores.tab, stores.browser]) {
    try {
      storage?.setItem(TRIP_KEY, query);
    } catch (error) {
      console.warn("trip_save_failed", { error: message(error) });
    }
  }
}

export function clearTrip(stores: TripStores): void {
  for (const storage of [stores.tab, stores.browser]) {
    try {
      storage?.removeItem(TRIP_KEY);
    } catch (error) {
      console.warn("trip_clear_failed", { error: message(error) });
    }
  }
}

/** Whether the address names any place, even one that can't be read. */
export function namesPlace(address: Pick<URLSearchParams, "has">): boolean {
  return PLACE_PARAMS.some((name) => address.has(name));
}

/** Whether the kept trip comes back as the address changes: only when it stops naming a place
 * (the view's own link, Back), never after New trip or between two addresses with no place. */
export function returnsToKeptTrip(
  namedBefore: boolean,
  namesNow: boolean,
  newTripPressed: boolean,
): boolean {
  return namedBefore && !namesNow && !newTripPressed;
}

/** The kept trip as it comes back at `now`, this tab's before the browser's; null when nothing is
 * kept or the address names any place, so a broken link isn't swapped for another trip. */
export function queryToRestore(
  address: Pick<URLSearchParams, "has">,
  stores: TripStores,
  now: number,
): string | null {
  if (namesPlace(address)) return null;
  const kept = loadTrip(stores.tab) ?? loadTrip(stores.browser);
  return kept === null ? null : restoredQuery(kept, now);
}

/** A kept trip's places held out of its address for Find routes, with the route picked among
 * the ones found for them. */
export type Waiting = Pick<TripSettings, "from" | "via" | "to" | "route">;

/** A kept trip as the route view brings it back: its address query, and what is held out of it
 * for Find routes (null when nothing is). */
export interface Restore {
  query: string;
  waiting: Waiting | null;
}

/** The kept trip as it comes back: whole when this page already holds its routes, else with its
 * places held out of the address for Find routes, as only that or a shared link may pay for a
 * route search. */
export function holdUnsearched(query: string, holdsRoutes: (points: LatLon[]) => boolean): Restore {
  const settings = parseTrip(new URLSearchParams(query));
  const points = routePoints(settings);
  if (points === null || holdsRoutes(points)) return { query, waiting: null };
  const { from, via, to, route } = settings;
  const rest = { ...settings, from: null, via: null, to: null, route: 0 };
  return { query: tripQuery(rest), waiting: { from, via, to, route } };
}

/** The kept trip still coming back, or null once the address shows it or names a place, even one
 * that can't be read: that address is shown as it is, never the trip shown before. */
export function stillRestoring(
  restored: string | null,
  address: Pick<URLSearchParams, "has" | "get">,
): string | null {
  if (namesPlace(address) || restored === tripQuery(parseTrip(address))) return null;
  return restored;
}

/** The trip the route view shows, as its address query: the kept one while it comes back, else
 * the address's own; null for none. */
export function shownTrip(restored: string | null, address: TripSettings): string | null {
  return restored ?? (holdsTrip(address) ? tripQuery(address) : null);
}
