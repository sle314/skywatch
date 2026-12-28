import { listContent } from "@/accounts/merge-lists";
import { clearDays, hasDays, setCityDay } from "@/cities/city-lists";
import type { ListCity, SavedCityList, WrittenList } from "@/cities/list-validation";

/** The saved list the cities were opened from or last saved as, and its `stamp` as it was
 * stored then, which tells whether it changed since. */
export interface TripList {
  id: string;
  stamp: string;
  /** The trip's first day then, which stands for the list's own: a first day outside the
   * forecast opens on the forecast's nearest day, which moves as the days go by. */
  tiedStart?: string;
}

/** The tie to `list`, the trip then starting on `tiedStart`. */
export function tieTo(list: SavedCityList, tiedStart: string | undefined): TripList {
  const tie = { id: list.id, stamp: listStamp(list) };
  return tiedStart ? { ...tie, tiedStart } : tie;
}

/** The cities being looked at and, when they have days, the date of the trip's first day. */
export interface WorkingTrip {
  cities: ListCity[];
  start?: string;
  list?: TripList;
}

/** A short hash of what a list holds beyond its name (`listContent`), so the working trip can
 * tell whether the list it came from changed without keeping a copy of it. */
export function listStamp(list: Pick<WrittenList, "start" | "cities" | "route">): string {
  // FNV-1a, 32 bits: no security rests on it, only telling two versions of a list apart.
  let hash = 0x811c9dc5;
  for (const char of listContent(list)) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** The stamp of a list's first day, places and days alone, which its route settings keep to tell
 * whether they still fit it: `listStamp` also hashes the settings, and so the stamp inside them. */
export const placesStamp = (list: Pick<SavedCityList, "start" | "cities">): string =>
  listStamp({ start: list.start, cities: list.cities });

/** The trip of `cities` starting on `start`, which only a trip with days keeps, from the saved
 * `list`, which an empty trip drops. */
export function tripOf(
  cities: ListCity[],
  start: string | undefined,
  list?: TripList,
): WorkingTrip {
  const trip = hasDays(cities) && start ? { cities, start } : { cities };
  return list && cities.length > 0 ? { ...trip, list } : trip;
}

/** Where a change is made: the comparison's `shown` day, from which its rows count, or another
 * view, which shows no day of the trip. */
export interface TripView {
  shown: string;
  compare: boolean;
}

/** The trip with new cities (added, removed, reordered, a day set). With days, it starts on the
 * day the comparison shows, so its rows and the stored first day never drift apart; another view
 * keeps the trip's own. */
export const tripWithCities = (
  trip: WorkingTrip,
  cities: ListCity[],
  { shown, compare }: TripView,
) => tripOf(cities, compare ? shown : trip.start, trip.list);

/** The first day to save the trip with, by the same rule; none without days. */
export const tripStart = (trip: WorkingTrip, view: TripView) =>
  tripWithCities(trip, trip.cities, view).start;

/** `date` moved into the `reachable` days (`YYYY-MM-DD`, in order), the nearest end when outside. */
function within(date: string, reachable: string[]): string {
  const first = reachable[0] ?? date;
  const last = reachable.at(-1) ?? date;
  if (date < first) return first;
  return date > last ? last : date;
}

/** The trip a saved list opens as: its places, days and first day, moved into the `reachable`
 * days of the forecast, so the trip starts where the comparison's stepper can show it. */
export const loadedTrip = (list: SavedCityList, reachable: string[]) =>
  tripOf(list.cities, loadedStart(list, reachable));

/** The list's first day moved into the `reachable` days, by the same rule; none without one.
 * Kept for a list without days too, where it is only the day to show, not part of the trip. */
export const loadedStart = (list: Pick<SavedCityList, "start">, reachable: string[]) =>
  list.start ? within(list.start, reachable) : undefined;

/** The trip with one place set to `day`; only the comparison sets days. */
export const tripWithDay = (trip: WorkingTrip, id: string, day: number, shown: string) =>
  tripWithCities(trip, setCityDay(trip.cities, id, day), { shown, compare: true });

/** Every place back on the first day, so the trip has no first day of its own. */
export const tripWithoutDays = (trip: WorkingTrip): WorkingTrip =>
  tripOf(clearDays(trip.cities), undefined, trip.list);

/** The trip after the comparison steps to `date`: with days, the whole trip moves with it. */
export function steppedTrip(trip: WorkingTrip, date: string): WorkingTrip {
  return hasDays(trip.cities) && trip.start !== date ? { ...trip, start: date } : trip;
}

/** The working trip (`snapshot`, as it is when a save's answer lands) once saved as `saved`
 * from a trip starting on `sentStart`: from that list, with its stamp, when its cities are still
 * the list's (a step meanwhile only moves its start), taking the list's first day when it had
 * none; null when they changed meanwhile and aren't that list. */
export function tripSavedAs(
  snapshot: WorkingTrip,
  saved: SavedCityList,
  sentStart = saved.start,
): WorkingTrip | null {
  if (listContent({ cities: snapshot.cities }) !== listContent({ cities: saved.cities })) {
    return null;
  }
  return tripOf(snapshot.cities, snapshot.start ?? saved.start, tieTo(saved, sentStart));
}
