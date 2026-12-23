import type { LatLon } from "@/routing/types";
import { isRecord } from "@/shared/json";
import {
  holdsTrip,
  parseTrip,
  restoredQuery,
  routePoints,
  TRIP_PARAMS,
  type TripSettings,
  tripQuery,
} from "@/trip/trip-url";

/** The parts of `localStorage` used here, so tests can hand in a fake. */
export type TripStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Where the trip is kept: per tab, so two tabs each get their own back, and per browser, for a
 * new tab or visit. */
export type TripStores = { tab: TripStorage | null; browser: TripStorage | null };

const TRIP_KEY = "weather-trip";
const PICKED_KEY = "weather-trip-places";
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

/** The address a kept trip comes back at: its query, then every key of the current address the
 * trip doesn't own (a failed sign-in's `error`), so bringing the trip back keeps what that
 * address was showing. */
export function restoredAddress(pathname: string, keptQuery: string, current: URLSearchParams) {
  const params = new URLSearchParams(keptQuery);
  const tripKeys: readonly string[] = TRIP_PARAMS;
  for (const [key, value] of current) if (!tripKeys.includes(key)) params.append(key, value);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** A kept trip's places held out of its address for Find routes, with the route picked among
 * the ones found for them and the nights chosen on it. */
export type Waiting = Pick<TripSettings, "from" | "vias" | "to" | "route" | "nights">;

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
  const { from, vias, to, route, nights } = settings;
  const rest = { ...settings, from: null, vias: [], to: null, route: 0, nights: [] };
  return { query: tripQuery(rest), waiting: { from, vias, to, route, nights } };
}

/** The kept trip still coming back, or null once the address shows it or names a place, even one
 * that can't be read: that address is shown as it is, never the trip shown before. */
export function stillRestoring(
  restored: string | null,
  address: Pick<URLSearchParams, "has" | "get" | "getAll">,
): string | null {
  if (namesPlace(address) || restored === tripQuery(parseTrip(address))) return null;
  return restored;
}

/** The trip the route view shows, as its address query: the kept one while it comes back, else
 * the address's own; null for none. */
export function shownTrip(restored: string | null, address: TripSettings): string | null {
  return restored ?? (holdsTrip(address) ? tripQuery(address) : null);
}

type Places = Pick<TripSettings, "from" | "vias" | "to">;

/** Places picked in the route's fields but not searched yet, and the places shown when they were
 * picked, each as an address query. Kept per tab, as Next may drop a page left a while. */
export interface PickedPlaces {
  shown: string;
  draft: string;
}

/** Just the places, as an address query. */
export const placesQuery = ({ from, vias, to }: Places): string =>
  tripQuery({ ...parseTrip(new URLSearchParams()), from, vias, to });

const isPicked = (value: unknown): value is PickedPlaces =>
  isRecord(value) && typeof value.shown === "string" && typeof value.draft === "string";

/** The places picked but not searched, or null when there are none to read. */
export function loadPicked(storage: TripStorage | null): PickedPlaces | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(PICKED_KEY);
    if (text === null) return null;
    const value: unknown = JSON.parse(text);
    if (isPicked(value)) return value;
    console.warn("stored_value_unreadable", { key: PICKED_KEY });
    return null;
  } catch (error) {
    console.warn("trip_places_load_failed", { error: message(error) });
    return null;
  }
}

/** Keeps the places picked, or forgets them for null; a browser that refuses only loses them. */
export function savePicked(storage: TripStorage | null, picked: PickedPlaces | null): void {
  try {
    if (picked === null) storage?.removeItem(PICKED_KEY);
    else storage?.setItem(PICKED_KEY, JSON.stringify(picked));
  } catch (error) {
    console.warn("trip_places_save_failed", { error: message(error) });
  }
}

/** The places picked to start the fields from, when they were picked over the places `shown`
 * now; null for another trip's. */
export function keptPlaces(picked: PickedPlaces | null, shown: Places): Places | null {
  if (picked === null || picked.shown !== placesQuery(shown)) return null;
  const { from, vias, to } = parseTrip(new URLSearchParams(picked.draft));
  return { from, vias, to };
}
