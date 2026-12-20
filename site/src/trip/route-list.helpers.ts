import type { CityListDraft } from "@/cities/city-lists";
import type { ListCity } from "@/cities/list-validation";
import { MAX_DAY } from "@/cities/list-validation";
import { countryName, instantDate } from "@/i18n/format";
import type { Stop } from "@/trip/stops";
import { stopTimes, type TimelineStop } from "@/trip/timeline";
import type { TripSettings } from "@/trip/trip-url";
import type { Places } from "@/trip/trip-workspace.helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole calendar days from one `YYYY-MM-DD` date to another, counted on the dates in UTC, so a
 * day the clocks change on (23 or 25 hours long) still counts as one. */
const datesApart = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** For each arrival, the day of the trip it falls on in the viewer's calendar: 0 on the
 * departure's date, 1 the date after, and so on. */
export function calendarDays(arrivals: number[], departure: number, timeZone?: string): number[] {
  const first = instantDate(departure, timeZone);
  return arrivals.map((arrival) => datesApart(first, instantDate(arrival, timeZone)));
}

/** The trip's places and the nights chosen on it, which a list keeps as they were picked. */
type RoutePlaces = Places & Partial<Pick<TripSettings, "nights">>;

/** The trip's own place a start, via or end stop stands for, whose stop id is just its kind, or
 * the chosen night a night's own stop stands for, at the same spot. */
function ownPlace(stop: Stop, places: RoutePlaces) {
  if (stop.kind === "start") return places.from;
  if (stop.kind === "via") return places.via;
  if (stop.kind === "night") {
    const night = places.nights?.find(
      ({ place }) => place.latitude === stop.latitude && place.longitude === stop.longitude,
    );
    return night?.place ?? null;
  }
  return stop.kind === "end" ? places.to : null;
}

/** The route's named stops as places of a city list, in order, each on its day of the trip
 * (`days`, one per stop). Km marks are left out, as a list holds places. A place met again (a
 * town passed on the way back, a round trip's end) gets its own id, `~2`, `~3`…, so each visit
 * keeps its day. A place reached past a list's last day goes on that day, as a list read back
 * drops a later day and would put the place on the first. */
export function routeListCities(stops: Stop[], places: RoutePlaces, days: number[]): ListCity[] {
  const seen = new Map<string, number>();
  const cities: ListCity[] = [];
  stops.forEach((stop, index) => {
    if (stop.kind === "mark") return;
    const own = ownPlace(stop, places);
    const city = own ?? {
      id: stop.id,
      name: stop.name,
      country: countryName(stop.countryCode),
      latitude: stop.latitude,
      longitude: stop.longitude,
    };
    const visits = (seen.get(city.id) ?? 0) + 1;
    seen.set(city.id, visits);
    const id = visits > 1 ? `${city.id}~${visits}` : city.id;
    const day = Math.min(days[index] ?? 0, MAX_DAY);
    cities.push(day > 0 ? { ...city, id, day } : { ...city, id });
  });
  return cities;
}

/** "Zagreb → Lisbon", the name a saved route is offered under. */
export const defaultListName = (places: Places) =>
  [places.from, places.to].flatMap((place) => (place ? [place.name] : [])).join(" → ");

/**
 * The list a route is saved as: its named stops, each on the calendar day it is reached when the
 * trip has a `departure` (from which the list then starts), or on its day of driving
 * (`timeline`) without one, as there is no clock to tell midnight by.
 */
export function routeListDraft(
  stops: Stop[],
  places: RoutePlaces,
  timeline: TimelineStop[],
  departure: number | null,
  timeZone?: string,
): CityListDraft {
  const days =
    departure === null
      ? timeline.map((stop) => stop.day)
      : calendarDays(stopTimes(timeline, departure).arrivals, departure, timeZone);
  const draft = { name: defaultListName(places), cities: routeListCities(stops, places, days) };
  return departure === null ? draft : { ...draft, start: instantDate(departure, timeZone) };
}
