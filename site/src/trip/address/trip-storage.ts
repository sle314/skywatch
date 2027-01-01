import type { LatLon } from "@/routing/types";
import { isRecord } from "@/shared/json";
import type { KeyStorage } from "@/shared/page-storage";
import { asText, storedValue } from "@/shared/stored-value";
import {
  holdsTrip,
  isTripKey,
  parseTrip,
  restoredQuery,
  routePoints,
  type TripSettings,
  tripQuery,
  tripSettings,
} from "@/trip/address/trip-url";

/** Where the trip is kept: per tab, so two tabs each get their own back, and per browser, for a
 * new tab or visit. */
export type TripStores = { tab: KeyStorage | null; browser: KeyStorage | null };

const TRIP_KEY = "weather-trip";
const PICKED_KEY = "weather-trip-places";
const PLACE_PARAMS = ["from", "via", "to"] as const;

const trip = storedValue<string>({
  key: TRIP_KEY,
  ...asText,
  isValue: (query): query is string =>
    typeof query === "string" && holdsTrip(parseTrip(new URLSearchParams(query))),
  logEvents: { readFailed: "trip_read_failed", saveFailed: "trip_save_failed" },
});

/** The trip last shown, as its address query, or null when there is none to read. */
export const loadTrip = trip.load;

/** Keeps the trip's address query; a browser that refuses only loses it for the next visit. */
export function saveTrip(stores: TripStores, query: string): void {
  trip.save(stores.tab, query);
  trip.save(stores.browser, query);
}

export function clearTrip(stores: TripStores): void {
  trip.save(stores.tab, null);
  trip.save(stores.browser, null);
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
 * kept or the address names any place, so a broken link isn't swapped for another trip. A stale
 * departure is kept when `keepDeparture` (while comparing, so the trip shown can't become "now"
 * while its copies read "Already left"). */
export function queryToRestore(
  address: Pick<URLSearchParams, "has">,
  stores: TripStores,
  now: number,
  keepDeparture = false,
): string | null {
  if (namesPlace(address)) return null;
  const kept = loadTrip(stores.tab) ?? loadTrip(stores.browser);
  if (kept === null) return null;
  return keepDeparture ? tripQuery(tripSettings(kept)) : restoredQuery(kept, now);
}

/** The address a kept trip comes back at: its query, then every key of the current address the
 * trip doesn't own (a failed sign-in's marker), so bringing the trip back keeps what that
 * address was showing. */
export function restoredAddress(pathname: string, keptQuery: string, current: URLSearchParams) {
  const params = new URLSearchParams(keptQuery);
  for (const [key, value] of current) if (!isTripKey(key)) params.append(key, value);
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

const picked = storedValue<PickedPlaces>({
  key: PICKED_KEY,
  isValue: isPicked,
  logEvents: { readFailed: "trip_places_read_failed", saveFailed: "trip_places_save_failed" },
});

/** The places picked but not searched, or null when there are none to read. */
export const loadPicked = picked.load;

/** Keeps the places picked, or forgets them for null; a browser that refuses only loses them. */
export const savePicked = picked.save;

/** The places picked to start the fields from, when they were picked over the places `shown`
 * now; null for another trip's. */
export function keptPlaces(picked: PickedPlaces | null, shown: Places): Places | null {
  if (picked === null || picked.shown !== placesQuery(shown)) return null;
  const { from, vias, to } = parseTrip(new URLSearchParams(picked.draft));
  return { from, vias, to };
}
