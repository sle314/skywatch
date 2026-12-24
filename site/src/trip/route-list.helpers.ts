import { type CityListDraft, lastDay } from "@/cities/city-lists";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { MAX_DAY } from "@/cities/list-validation";
import { countryName, instantDate, laterDate } from "@/i18n/format";
import { haversineKm } from "@/routing/geometry";
import { type Stop, sameStoredSpot } from "@/trip/stops";
import { stopTimes, type TimelineStop } from "@/trip/timeline";
import {
  DRIVE_HOURS,
  departureWindow,
  nextFullHour,
  parseTrip,
  type TripNight,
  type TripSettings,
  tripQuery,
} from "@/trip/trip-url";
import type { Places } from "@/trip/trip-workspace.helpers";
import type { City } from "@/weather/types";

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

/** The trip's own place a start or end stop stands for, or the place to pass or chosen night a
 * via's or night's own stop stands for, at the same spot (such a stop copies its place's). */
function ownPlace(stop: Stop, places: RoutePlaces) {
  if (stop.kind === "start") return places.from;
  if (stop.kind === "via") return places.vias.find((via) => sameStoredSpot(via, stop)) ?? null;
  if (stop.kind === "night") {
    return places.nights?.find(({ place }) => sameStoredSpot(place, stop))?.place ?? null;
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
 * trip has a `departure` (from which the list then starts, each later day leaving at its own
 * time, `leaveAt`), or on its day of driving (`timeline`) without one, as there is no clock to
 * tell midnight by.
 */
export function routeListDraft(
  stops: Stop[],
  places: RoutePlaces,
  timeline: TimelineStop[],
  departure: number | null,
  timeZone?: string,
  leaveAt: readonly (string | null)[] = [],
): CityListDraft {
  const days =
    departure === null
      ? timeline.map((stop) => stop.day)
      : calendarDays(stopTimes(timeline, departure, leaveAt).arrivals, departure, timeZone);
  const draft = { name: defaultListName(places), cities: routeListCities(stops, places, days) };
  return departure === null ? draft : { ...draft, start: instantDate(departure, timeZone) };
}

/** A place named like another this near it is the same town: a round trip's list may end at a
 * namesake found by search, with slightly other coordinates. */
const SAME_TOWN_KM = 5;

function sameTown(a: City, b: City): boolean {
  if (a.latitude === b.latitude && a.longitude === b.longitude) return true;
  const sameName = a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
  return sameName && haversineKm(a, b) <= SAME_TOWN_KM;
}

/** The trip a list opens as: from its first place to its last, or, for a round trip (its last
 * place is its first), turning back at the place farthest from the start, the inverse of saving a
 * route that turns back at its stop on the way. Null when there is nowhere to go. */
export function listRoutePlaces(cities: ListCity[]): Places | null {
  const from = cities[0];
  const to = cities.at(-1);
  if (!from || !to || cities.length < 2) return null;
  if (!sameTown(from, to)) return { from, vias: [], to };
  let via: ListCity | null = null;
  for (const city of cities) {
    if (sameTown(city, from)) continue;
    if (via === null || haversineKm(from, city) > haversineKm(from, via)) via = city;
  }
  return via ? { from, vias: [via], to } : null;
}

/** Where each place to pass (`vias`) stands in `cities`, each found at its spot after the one
 * before; none when one isn't found, as counting the rest would put every later night a leg
 * early. */
function viaIndexes(cities: ListCity[], vias: City[]): number[] {
  const found: number[] = [];
  for (const via of vias) {
    const from = (found.at(-1) ?? -1) + 1;
    const index = cities.findIndex((city, at) => at >= from && sameStoredSpot(city, via));
    if (index < 0) return [];
    found.push(index);
  }
  return found;
}

/** The nights a list's days stand for, the inverse of `routeListCities`: the last place (in the
 * list's order) of each day but its final one, in the list's order, each on the leg after as many
 * places to pass (`vias`) as come before it, so a night at one is on the leg
 * that reaches it. A place at the start or the destination, or met again on the same leg, ends no
 * day of its own, so it is left out. */
export function listNights(cities: ListCity[], vias: City[] = []): TripNight[] {
  const start = cities[0];
  const end = cities.at(-1);
  if (!start || !end) return [];
  const final = lastDay(cities);
  const turns = viaIndexes(cities, vias);
  const lastOfDay = new Map<number, number>();
  cities.forEach((city, index) => {
    lastOfDay.set(city.day ?? 0, index);
  });
  const nights: TripNight[] = [];
  for (const [index, city] of cities.entries()) {
    const day = city.day ?? 0;
    if (day === final || lastOfDay.get(day) !== index) continue;
    if (sameTown(city, start) || sameTown(city, end)) continue;
    const leg = turns.filter((turn) => turn < index).length;
    if (nights.some((night) => night.leg === leg && sameTown(night.place, city))) continue;
    nights.push({ place: city, leg });
  }
  return nights.slice(0, DRIVE_HOURS.days);
}

/** The departure a list's first day opens the route on: that date at the hour the route would
 * leave by default, moved back to the last day the forecast reaches at that hour, as the
 * departure field takes no other; null (the default itself) when it has none or it isn't after
 * the default's day. */
export function listDeparture(start: string | undefined, now: Date): string | null {
  const [date, time] = nextFullHour(now).split("T");
  if (!start || !date || start <= date) return null;
  const { max } = departureWindow(now);
  const maxDay = max.slice(0, 10);
  const lastReached = `${maxDay}T${time}` <= max ? maxDay : laterDate(maxDay, -1);
  const day = start < lastReached ? start : lastReached;
  return day > date ? `${day}T${time}` : null;
}

/** The route view's address for a saved list (`listRoutePlaces`), its days ending at chosen
 * nights, leaving on its first day; null when it opens no route. */
export function listRouteHref(list: SavedCityList, now: Date): string | null {
  const places = listRoutePlaces(list.cities);
  if (!places) return null;
  const query = tripQuery({
    ...parseTrip(new URLSearchParams()),
    ...places,
    depart: listDeparture(list.start, now),
    nights: listNights(list.cities, places.vias),
  });
  return `/?${query}`;
}
