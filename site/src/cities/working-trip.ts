import { clearDays, hasDays, setCityDay } from "@/cities/city-lists";
import type { ListCity, SavedCityList } from "@/cities/list-validation";

/** The cities being looked at and, when they have days, the date of the trip's first day. */
export interface WorkingTrip {
  cities: ListCity[];
  start?: string;
}

/** The trip of `cities` starting on `start`, which only a trip with days keeps. */
export const tripOf = (cities: ListCity[], start: string | undefined): WorkingTrip =>
  hasDays(cities) && start ? { cities, start } : { cities };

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
) => tripOf(cities, compare ? shown : trip.start);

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
export const loadedStart = (list: SavedCityList, reachable: string[]) =>
  list.start ? within(list.start, reachable) : undefined;

/** The trip with one place set to `day`; only the comparison sets days. */
export const tripWithDay = (trip: WorkingTrip, id: string, day: number, shown: string) =>
  tripWithCities(trip, setCityDay(trip.cities, id, day), { shown, compare: true });

/** Every place back on the first day, so the trip has no first day of its own. */
export const tripWithoutDays = (trip: WorkingTrip): WorkingTrip => ({
  cities: clearDays(trip.cities),
});

/** The trip after the comparison steps to `date`: with days, the whole trip moves with it. */
export function steppedTrip(trip: WorkingTrip, date: string): WorkingTrip {
  return hasDays(trip.cities) && trip.start !== date ? { ...trip, start: date } : trip;
}
