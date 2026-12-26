import type { Translate } from "@/i18n";
import { clockTime, countryName, instantTime, listText } from "@/i18n/format";
import type { Route, RoutingError, TownsSource } from "@/routing/types";
import { distinctRoads } from "@/trip/route-labels";
import type { Waiting } from "@/trip/trip-storage";
import type { TripSettings } from "@/trip/trip-url";
import type { ConditionText } from "@/weather/describe";
import type { Highlight } from "@/weather/highlights";
import type { City } from "@/weather/types";

export type TripText = ConditionText &
  Translate<
    | "trip.title"
    | "trip.departureOutside"
    | "trip.departureIncomplete"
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
    | "trip.stops"
    | "trip.stopsSummary"
    | "trip.kmMark"
    | "town.forecastFor"
    | "town.localTime"
    | "trip.kmFromStart"
    | "trip.beyond"
    | "trip.past"
    | "trip.missing"
    | "trip.timesIn"
    | "trip.nonStop"
    | "trip.drivingDay"
    | "trip.dayHeading"
    | "trip.dayRoute"
    | "trip.dayDrive"
    | "trip.dayTimes"
    | "trip.dayArrives"
    | "trip.dayLeavesAt"
    | "trip.dayHighest"
    | "trip.sleepIn"
    | "trip.sleepBooking"
    | "trip.sleepMaps"
    | "trip.sleepAirbnb"
    | "trip.sleepLinkLabel"
    | "trip.sleepMapsQuery"
    | "trip.altitude"
    | "trip.altitudeLabel"
    | "trip.dayStops"
    | "trip.dayHoursOn"
    | "trip.dayHoursOnAndAfter"
    | "trip.dayHoursEvery"
    | "trip.dayHoursEveryFrom"
    | "trip.dayHoursAsLast"
    | "trip.dayHoursUnit"
    | "trip.dayHoursUnitEvery"
    | "trip.dayHoursNonStop"
    | "trip.nightIn"
    | "trip.nightInLeaves"
    | "trip.driveNote"
    | "trip.nightsDriveNote"
    | "trip.nightsNonStop"
    | "trip.nightOffRoute"
    | "trip.nightChoose"
    | "trip.sleepElsewhereInstead"
    | "trip.sleepElsewhereNear"
    | "trip.nightChosen"
    | "trip.removeNight"
    | "trip.longDay"
    | `trip.highlight.${Highlight}`
    | `trip.highlightRow.${Highlight | "windSustained"}`
    | "trip.highlightLeaving"
    | `trip.highlightCount.${Highlight}`
    | "trip.highlightCountUntil"
    | "trip.driveEndsAt"
    | "trip.driveDayHoursChosen"
    | "trip.nightAtStart"
    | "trip.nightAtEnd"
    | "trip.driveHours"
    | "day.degrees"
    | "day.percent"
    | "day.speed"
    | "day.millimetres"
  >;

export type Places = Pick<TripSettings, "from" | "vias" | "to">;

/** Just a trip's places, so nothing else it carries rides along with them. */
export const placesOf = ({ from, vias, to }: Places): Places => ({ from, vias, to });

/** Whether two places are at the same spot, or both unset. */
export const sameSpot = (a: City | null, b: City | null) =>
  a?.latitude === b?.latitude && a?.longitude === b?.longitude;

/** Whether two lists of places to pass hold the same spots in the same order. */
export const sameVias = (a: City[], b: City[]) =>
  a.length === b.length && a.every((city, index) => sameSpot(city, b[index] ?? null));

/** Whether a trip's start, places to pass (in order) and end are each at the same spot. */
export const samePlaces = (a: Places, b: Places) =>
  sameSpot(a.from, b.from) && sameVias(a.vias, b.vias) && sameSpot(a.to, b.to);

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

/** "Drives 4 h, 8 h, 3 h a day, each day leaving at 08:00", led by the places of the chosen
 * nights that end a day (`nights`) when there are any, and "leaving at 08:00 unless a day says
 * otherwise" when a later day leaves at its own time (`leaveAt`); null when driving without
 * stops. */
export function driveNote(
  drive: number[],
  nights: string[],
  departure: number,
  t: TripText,
  timeZone?: string,
  leaveAt: readonly (string | null)[] = [],
): string | null {
  const time = clockTime(departure, timeZone);
  const departs = instantTime(departure, timeZone);
  const own = String(leaveAt.some((entry) => entry !== null && entry !== departs));
  const hours = drive.map((hours) => t("trip.driveHours", { hours })).join(", ");
  if (nights.length === 0) {
    return drive.length === 0 ? null : t("trip.driveNote", { hours, time, own });
  }
  const places = listText(nights);
  return drive.length === 0
    ? t("trip.nightsNonStop", { places, time, own })
    : t("trip.nightsDriveNote", { places, hours, time, own });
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
