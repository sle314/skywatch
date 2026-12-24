import { isIsoDate, isListId, type SavedCityList } from "@/cities/list-validation";
import { listStamp } from "@/cities/working-trip";
import { isRecord } from "@/shared/json";
import { loadTrip, placesQuery, type TripStorage } from "@/trip/trip-storage";
import { parseTrip } from "@/trip/trip-url";
import { HIGHLIGHTS, type Highlight } from "@/weather/highlights";

/** The saved list the route view's trip was opened from or last saved as, per tab, so its Save
 * dialog can offer to update it. */
export interface RouteListTie {
  id: string;
  /** `listStamp` of the list then, which tells whether it changed since. */
  stamp: string;
  /** The date the route left on then, which stands for the list's first day while it still
   * does: a first day beyond the forecast opens on the forecast's last day. */
  openedStart: string | null;
  /** The weather ticked then, so an update keeps the list's own ticks until they change. */
  openedTicks: Highlight[];
  /** The places of the trip tied then (`placesQuery`), which a route view opening on other places
   * isn't tied by. */
  places: string;
  /** Whether the route was opened from the list, rather than saved as it. */
  opened: boolean;
}

const TIE_KEY = "weather-trip-list";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The places of the trip an address query names, as `placesQuery` writes them. */
const tripPlaces = (query: string | null) =>
  placesQuery(parseTrip(new URLSearchParams(query ?? "")));

/** The tie to `list` of the route view's `trip` (its address query) opened from it, then leaving
 * on `openedStart` with the weather `ticked`. */
export const tieTo = (
  list: SavedCityList,
  openedStart: string | null,
  ticked: readonly Highlight[],
  trip: string | null,
): RouteListTie => ({
  id: list.id,
  stamp: listStamp(list),
  openedStart,
  openedTicks: HIGHLIGHTS.filter((kind) => ticked.includes(kind)),
  places: tripPlaces(trip),
  opened: true,
});

const isTie = (value: unknown): value is RouteListTie =>
  isRecord(value) &&
  isListId(value.id) &&
  typeof value.stamp === "string" &&
  (value.openedStart === null || isIsoDate(value.openedStart)) &&
  Array.isArray(value.openedTicks) &&
  value.openedTicks.every((kind) => HIGHLIGHTS.includes(kind)) &&
  typeof value.places === "string" &&
  typeof value.opened === "boolean";

/** The tie kept in this tab, or null when there is none to read. */
export function loadTie(storage: TripStorage | null): RouteListTie | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(TIE_KEY);
    if (text === null) return null;
    const value: unknown = JSON.parse(text);
    if (isTie(value)) return value;
    console.warn("stored_value_unreadable", { key: TIE_KEY });
    return null;
  } catch (error) {
    console.warn("route_list_tie_load_failed", { error: message(error) });
    return null;
  }
}

/** Keeps the tie, or forgets it for null; a browser that refuses only loses the offer to update. */
export function saveTie(storage: TripStorage | null, tie: RouteListTie | null): void {
  try {
    if (tie === null) storage?.removeItem(TIE_KEY);
    else storage?.setItem(TIE_KEY, JSON.stringify(tie));
  } catch (error) {
    console.warn("route_list_tie_save_failed", { error: message(error) });
  }
}

/** Whether the tie still stands for a route view opening on the trip `address` (its query, null
 * when it names no place): on the places it was tied on, or those this tab keeps (a reload, or a
 * return to the view after editing them), but not on others a link or Back opened, which Update
 * would otherwise write over the list. */
export function tieHolds(tie: RouteListTie, address: string | null, tabTrip: string | null) {
  if (address === null) return true;
  const places = tripPlaces(address);
  return places === tie.places || places === tripPlaces(tabTrip);
}

/** Forgets the tab's tie when the route view opens on a trip it doesn't stand for (`tieHolds`). */
export function keepTieFor(storage: TripStorage | null, address: string | null): void {
  const tie = loadTie(storage);
  if (tie && !tieHolds(tie, address, loadTrip(storage))) saveTie(storage, null);
}

/** Takes `ticked` as the ticks the tab's tie opened with: ticks another tab changed (opening
 * another list as a route there) aren't this tab's change, which Update would write over the list. */
export function retie(storage: TripStorage | null, ticked: readonly Highlight[]): void {
  const tie = loadTie(storage);
  if (!tie) return;
  saveTie(storage, { ...tie, openedTicks: HIGHLIGHTS.filter((kind) => ticked.includes(kind)) });
}
