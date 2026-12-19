import type { Translate } from "@/i18n";
import { clockTime, countryName, instantDate, instantDay } from "@/i18n/format";
import type { Route, RoutingError, TownsSource } from "@/routing/types";
import { distinctRoads } from "@/trip/route-labels";
import { type Stop, weatherAt } from "@/trip/stops";
import { departureInstant } from "@/trip/trip-url";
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
    | "day.degrees"
    | "day.percent"
    | "day.speed"
    | "day.millimetres"
  >;

/** The departure to keep in the address: the one typed when it is a valid time the address
 * hasn't caught up with yet, else the address's own (null for the default). */
export function departureToKeep(typed: string, address: string | null, shown: string) {
  return typed !== shown && departureInstant(typed) !== null ? typed : address;
}

/** The departure field and the departure last written to the address (`pending`, null once the
 * address has it), after the address's departure changes to `address`. The field keeps what is
 * typed while it is being edited or while the address is still on an earlier keystroke, and
 * follows the address otherwise (a link, going back). */
export function departureOnAddressChange(
  field: { typed: string; pending: string | null; editing: boolean },
  address: string,
): { typed: string; pending: string | null } {
  const pending = field.pending === address ? null : field.pending;
  return { typed: field.editing || pending !== null ? field.typed : address, pending };
}

/** The departure on its way to the address once a valid time is typed and written: none when the
 * address already shows it with nothing else on the way, as the address then never changes to
 * clear it. */
export function pendingAfterTyping(typed: string, address: string, pending: string | null) {
  return typed === address && pending === null ? null : typed;
}

/** What the departure field shows once left: what was typed when it is a time (the address
 * catches up with it), else the trip's departure, so a half-typed time doesn't stay. */
export function departureOnLeave(typed: string, shown: string): string {
  return departureInstant(typed) === null ? shown : typed;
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
    rain: rainText(weather.precipitation, t),
    chance: chanceMark(weather.precipitationProbability, t),
    wind: t("day.speed", { value: weather.windSpeed }),
  };
}

const stopName = (stop: Stop, t: TripText) =>
  stop.kind === "mark" ? t("trip.kmMark", { km: stop.km }) : stop.name;

/**
 * The list of stops: where, how far, when the car gets there (with the day whenever it
 * changes), and the weather then. `forecast` holds each stop's hours and the days they were
 * asked over, or null while loading.
 */
export function stopRows(
  stops: Stop[],
  departure: number,
  forecast: { days: Span; hours: TimedWeather[][] } | null,
  t: TripText,
  timeZone?: string,
) {
  return stops.map((stop, index) => {
    const arrival = departure + stop.seconds * 1000;
    const previous = stops[index - 1];
    const newDay =
      !previous ||
      instantDate(departure + previous.seconds * 1000, timeZone) !== instantDate(arrival, timeZone);
    const at = forecast ? weatherAt(forecast.hours[index] ?? [], arrival, forecast.days) : null;
    return {
      // A town can come up again further on, so its id alone isn't unique.
      id: `${index}:${stop.id}`,
      edge: stop.kind === "start" || stop.kind === "end",
      name: stopName(stop, t),
      country: countryName(stop.countryCode),
      km: t("trip.kmFromStart", { km: stop.km }),
      time: clockTime(arrival, timeZone),
      day: newDay ? instantDay(arrival, timeZone) : null,
      weather: at?.status === "found" ? weatherView(at.weather, t) : null,
      note: at && at.status !== "found" ? t(`trip.${at.status}`) : null,
    };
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
