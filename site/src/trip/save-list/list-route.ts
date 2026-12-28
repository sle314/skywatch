import { isRecord } from "@/shared/json";
import { parseTrip, routePoints, tripQuery } from "@/trip/address/trip-url";
import { HIGHLIGHTS, type Highlight } from "@/weather/highlights";

/** The route settings a list saved from the route view keeps, so it opens as the same trip. */
export interface ListRoute {
  /** The route view's address query the list was saved from, as `tripQuery` writes it. */
  address: string;
  /** `placesStamp` of the list as saved: the settings speak for the list only while its first
   * day, places and days are as they were then. */
  stamp: string;
  /** The weather ticked under Highlight then, in `HIGHLIGHTS` order: empty when the list was
   * updated with none ticked, absent when it was saved with none (opening it leaves the ticks). */
  highlights?: Highlight[];
}

/** The longest address a list's settings keep: 48 places to pass with long non-Latin names fit,
 * percent-encoded. An account's 100 lists can then answer more than 1.5 MB: the 1 MB cap on an
 * action's body bounds only what the browser sends. */
export const MAX_ROUTE_ADDRESS = 16_000;

/** A `listStamp`: FNV-1a in base 36. */
const STAMP = /^[0-9a-z]{1,16}$/;

/** The address as `tripQuery` writes it, or null when it isn't a route's within the limit. Checked
 * again once written: `tripQuery` percent-encodes non-Latin names, which can grow them ninefold. */
function routeAddress(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_ROUTE_ADDRESS) return null;
  const settings = parseTrip(new URLSearchParams(value));
  if (routePoints(settings) === null) return null;
  const address = tripQuery(settings);
  return address.length <= MAX_ROUTE_ADDRESS ? address : null;
}

/** `value` as settings a list can be written with, only their own fields kept, or null when they
 * can't be. */
export function checkedRoute(value: unknown): ListRoute | null {
  if (!isRecord(value)) return null;
  const address = routeAddress(value.address);
  const { stamp, highlights } = value;
  if (address === null || typeof stamp !== "string" || !STAMP.test(stamp)) return null;
  if (!Array.isArray(highlights)) return { address, stamp };
  return { address, stamp, highlights: HIGHLIGHTS.filter((kind) => highlights.includes(kind)) };
}

/** Stored settings as read back: exactly those a save would take, so a list carrying them on is
 * never refused for them. */
export const readRoute = (value: unknown): ListRoute | undefined =>
  checkedRoute(value) ?? undefined;
