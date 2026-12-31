import { clockTime, countryName, instantTime, listText } from "@/i18n/format";
import type { Route } from "@/routing/types";
import type { Waiting } from "@/trip/address/trip-storage";
import type { Breaks } from "@/trip/days/breaks";
import { type Places, samePlaces } from "@/trip/places/trip-places.helpers";
import { distinctRoads } from "@/trip/stops/route-labels";
import { durationText, type TripText } from "@/trip/trip-text";

/** The route Find routes asks for: a kept trip's own while its places wait unchanged, else the
 * first; the view clamps it to the routes found, as a shared link's. */
export function routeOnFind(draft: Places, waiting: Waiting | null): number {
  return waiting && samePlaces(draft, waiting) ? waiting.route : 0;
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
/** The trip's driving note, with the breaks its times include when it has times (`breaks`) and
 * takes any. */
export function withBreaks(note: string, breaks: Breaks | null, t: TripText): string {
  return breaks?.on
    ? `${note} ${t("trip.breaksNote", { minutes: breaks.minutes, hours: breaks.everyHours })}`
    : note;
}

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
