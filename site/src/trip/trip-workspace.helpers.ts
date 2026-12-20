import type { Translate } from "@/i18n";
import { clockTime, countryName, instantDate, instantDay, weekdayTime } from "@/i18n/format";
import type { Route, RoutingError, TownsSource } from "@/routing/types";
import { distinctRoads } from "@/trip/route-labels";
import { type Stop, weatherAt } from "@/trip/stops";
import type { StopTimes, TimelineStop } from "@/trip/timeline";
import type { Waiting } from "@/trip/trip-storage";
import { departureInstant, type TripSettings } from "@/trip/trip-url";
import { conditionKind } from "@/weather/conditions";
import {
  type ConditionText,
  chanceMark,
  conditionText,
  rainText,
  temperatureMark,
} from "@/weather/describe";
import type { Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

export type TripText = ConditionText &
  Translate<
    | "trip.title"
    | "trip.subtitle"
    | "trip.clear"
    | "trip.spacingValue"
    | "trip.needPlaces"
    | "trip.notSearched"
    | "trip.routeName"
    | "trip.distance"
    | "trip.durationHours"
    | "trip.durationMinutes"
    | "trip.roads"
    | "trip.noRoads"
    | `trip.${RoutingError}`
    | "trip.stopsSummary"
    | "trip.kmMark"
    | "trip.kmFromStart"
    | "trip.beyond"
    | "trip.past"
    | "trip.missing"
    | "trip.timesIn"
    | "trip.nonStop"
    | "trip.drivingDay"
    | "trip.nightHere"
    | "trip.nightLeaves"
    | "trip.driveNote"
    | "trip.driveHours"
    | "day.degrees"
    | "day.percent"
    | "day.speed"
    | "day.millimetres"
  >;

/** The departure field's own state: what is typed (null while it shows the address's) and the
 * times written to the address from it since, in order. */
export interface DepartureField {
  draft: string | null;
  written: string[];
}

export const UNTOUCHED: DepartureField = { draft: null, written: [] };

const isTime = (draft: string | null): draft is string =>
  draft !== null && departureInstant(draft) !== null;

/** The field after typing `typed`, which goes to the address when it is a time. */
export function departureTyped(field: DepartureField, typed: string): DepartureField {
  return { draft: typed, written: isTime(typed) ? [...field.written, typed] : field.written };
}

/**
 * The field once the address's departure changes to `address`. The last time written arriving
 * settles it; an earlier one is the field's own write still catching up, so the draft stays;
 * anything else came from outside (a link, going back, the clock), and the field follows it.
 */
export function departureOnAddress(field: DepartureField, address: string): DepartureField {
  if (field.written.at(-1) === address) {
    // A half-typed time stays while the user is still at it.
    return { draft: field.draft === address ? null : field.draft, written: [] };
  }
  return field.written.includes(address) ? field : UNTOUCHED;
}

/** The field once left: a half-typed time gives way to the last one written, still on its way,
 * or to the address's. */
export function departureOnLeave(field: DepartureField): DepartureField {
  return isTime(field.draft) ? field : { ...field, draft: field.written.at(-1) ?? null };
}

/** The departure every other change writes to the address, so none puts back the one the field
 * replaces: the typed time, else the address's (null for the default). */
export function departureToKeep(field: DepartureField, address: string | null): string | null {
  return isTime(field.draft) ? field.draft : address;
}

export type Places = Pick<TripSettings, "from" | "via" | "to">;

/** Just a trip's places, so nothing else it carries rides along with them. */
export const placesOf = ({ from, via, to }: Places): Places => ({ from, via, to });

/** Whether two places are at the same spot, or both unset. */
export const sameSpot = (a: City | null, b: City | null) =>
  a?.latitude === b?.latitude && a?.longitude === b?.longitude;

/** Whether a trip's start, stop on the way and end are each at the same spot. */
export const samePlaces = (a: Places, b: Places) =>
  sameSpot(a.from, b.from) && sameSpot(a.via, b.via) && sameSpot(a.to, b.to);

/** The route Find routes asks for: a kept trip's own while its places wait unchanged, else the
 * first; the view clamps it to the routes found, as a shared link's. */
export function routeOnFind(draft: Places, waiting: Waiting | null): number {
  return waiting && samePlaces(draft, waiting) ? waiting.route : 0;
}

/** "Zagreb, Croatia" */
export function placeText(place: City): string {
  return place.country ? `${place.name}, ${place.country}` : place.name;
}

/** "25 h 40 min", or "40 min" under an hour. */
export function durationText(seconds: number, t: TripText): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0
    ? t("trip.durationHours", { hours, minutes: minutes % 60 })
    : t("trip.durationMinutes", { minutes });
}

/** One card per route found, each with what tells it apart. */
export function routeCards(routes: Route[], selected: number, t: TripText) {
  return routes.map((route, index) => {
    const roads = distinctRoads(routes, index);
    return {
      id: route.id,
      index,
      selected: index === selected,
      name: t("trip.routeName", { number: index + 1 }),
      distance: t("trip.distance", { km: route.distanceKm }),
      duration: durationText(route.durationSeconds, t),
      roads: roads.length > 0 ? t("trip.roads", { roads: roads.join(" · ") }) : t("trip.noRoads"),
      // A route that dips back into a country it left names it once.
      countries: [...new Set(route.countries.map((country) => country.code))]
        .map(countryName)
        .join(" → "),
    };
  });
}

function weatherView(weather: TimedWeather, t: TripText) {
  return {
    kind: conditionKind(weather.code),
    condition: conditionText(weather.code, t),
    temperature: temperatureMark(weather.temperature, t),
    rain: weather.precipitation === null ? null : rainText(weather.precipitation, t),
    chance:
      weather.precipitationProbability === null
        ? null
        : chanceMark(weather.precipitationProbability, t),
    wind: t("day.speed", { value: weather.windSpeed }),
  };
}

/** A stop's name, or "Km 255" for a km mark. */
export const stopName = (stop: Stop, t: TripText) =>
  stop.kind === "mark" ? t("trip.kmMark", { km: stop.km }) : stop.name;

/** The heading a row starts: with `times`, the date whenever it changes (so a day driven past
 * midnight shows the new one); without, "Day 2" where each day of driving starts, when the trip
 * takes more than one. */
function rowHeading(
  timeline: TimelineStop[],
  times: StopTimes | null,
  index: number,
  t: TripText,
  timeZone?: string,
): string | null {
  if (times) {
    const arrival = times.arrivals[index] ?? 0;
    const previous = times.arrivals[index - 1];
    const newDay =
      previous === undefined || instantDate(previous, timeZone) !== instantDate(arrival, timeZone);
    return newDay ? instantDay(arrival, timeZone) : null;
  }
  if (!timeline.some((stop) => stop.overnight)) return null;
  const day = timeline[index]?.day ?? 0;
  const startsDay = index === 0 || timeline[index - 1]?.overnight === true;
  return startsDay ? t("trip.drivingDay", { day: day + 1 }) : null;
}

/** "Night here · leaves Sun 08:00" at a stop a day of driving ends at, unless the car leaves as
 * soon as it gets in (a long stretch, such as a ferry, ran past the morning). */
function nightText(
  timeline: TimelineStop[],
  times: StopTimes | null,
  index: number,
  t: TripText,
  timeZone?: string,
): string | null {
  if (!timeline[index]?.overnight) return null;
  if (!times) return t("trip.nightHere");
  const leaves = times.leaves[index];
  if (leaves === undefined || leaves === null || leaves === times.arrivals[index]) return null;
  return t("trip.nightLeaves", weekdayTime(leaves, timeZone));
}

/**
 * The list of stops: where, how far, when the car gets there (with the day whenever it
 * changes), where each night is spent, and the weather then. `timeline` holds each stop's day
 * of driving; `times` the instants, null without a departure, when the rows are the places
 * alone. `forecast` holds each stop's hours and the days they were asked over, or null while
 * loading.
 */
export function stopRows(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes | null,
  forecast: { days: Span; hours: TimedWeather[][] } | null,
  t: TripText,
  timeZone?: string,
) {
  return stops.map((stop, index) => {
    const place = {
      // A town the route comes back past is listed again, so its id alone isn't unique.
      id: `${index}:${stop.id}`,
      chosen: stop.kind === "start" || stop.kind === "via" || stop.kind === "end",
      name: stopName(stop, t),
      country: countryName(stop.countryCode),
      km: t("trip.kmFromStart", { km: stop.km }),
      day: rowHeading(timeline, times, index, t, timeZone),
      night: nightText(timeline, times, index, t, timeZone),
    };
    const arrival = times?.arrivals[index];
    if (arrival === undefined) return { ...place, time: null, weather: null, note: null };
    const at = forecast ? weatherAt(forecast.hours[index] ?? [], arrival, forecast.days) : null;
    return {
      ...place,
      time: clockTime(arrival, timeZone),
      weather: at?.status === "found" ? weatherView(at.weather, t) : null,
      note: at && at.status !== "found" ? t(`trip.${at.status}`) : null,
    };
  });
}

/** "Drives 4 h, 8 h, 3 h a day, each day leaving at 08:00", or null when driving without stops. */
export function driveNote(
  drive: number[],
  departure: number,
  t: TripText,
  timeZone?: string,
): string | null {
  if (drive.length === 0) return null;
  return t("trip.driveNote", {
    hours: drive.map((hours) => t("trip.driveHours", { hours })).join(", "),
    time: clockTime(departure, timeZone),
  });
}

/** The credit each town source's licence asks for wherever its names are shown: GeoNames' CC BY
 * 4.0 and OpenStreetMap's ODbL. */
export const TOWNS_CREDITS = {
  geonames: { message: "creditGeoNames", href: "https://www.geonames.org/" },
  openstreetmap: {
    message: "creditOpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
  },
} as const satisfies Record<TownsSource, { message: string; href: string }>;
