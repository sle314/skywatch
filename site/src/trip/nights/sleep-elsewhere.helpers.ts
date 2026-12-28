import { haversineKm, type Projection, projectOnRoute } from "@/routing/geometry";
import type { Route } from "@/routing/types";
import type { TripNight, TripSettings } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { nightsWithout, searchedNight } from "@/trip/nights/trip-nights.helpers";
import { viasFull } from "@/trip/places/trip-places.helpers";
import {
  legOfRoute,
  NIGHT_END_KM,
  NIGHT_OFF_ROUTE_KM,
  NIGHT_SAME_TOWN_KM,
  type NightEnd,
  nightOnRoute,
  type Stop,
  sameStoredSpot,
  standsForNight,
  type ViaOnRoute,
} from "@/trip/stops/stops";
import type { City } from "@/weather/types";

/** Where a new place to pass goes among the route's: before the first one further along. */
export function viaInsertIndex(vias: ViaOnRoute[], km: number): number {
  const after = vias.findIndex((via) => via.at.km > km);
  return after === -1 ? vias.length : after;
}

/** Where a place meets the route: on the stretch passing nearest it when the route turns back,
 * else, or when that stretch can't be told, on the whole route. */
function placeOnRoute(
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  place: City,
): Projection | null {
  const whole = () => projectOnRoute(route.points, place);
  if (!vias.some((via) => via.turnsBack)) return whole();
  const { leg } = searchedNight(route, vias, place);
  return projectOnRoute(legOfRoute(route.points, vias, leg), place) ?? whole();
}

/** What spending the night at a town means for the trip: chosen on the route as it is; passed,
 * searching the route again; refused where it meets the route near the trip's start or end,
 * where no night is spent on the way; refused when the trip already passes as many places as it
 * can; or refused when the route can't tell where it would go (no point to meet it, or places
 * to pass it doesn't show, out of `viaCount` in the trip). */
export type SleepElsewhereKind = "onRoute" | "offRoute" | "atEnd" | "full" | "unplaceable";

export function sleepElsewhereKind(
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  place: City,
  viaCount: number,
): SleepElsewhereKind {
  const projection = placeOnRoute(route, vias, place);
  if (!projection) return "unplaceable";
  const lastKm = route.points.at(-1)?.km ?? 0;
  const meetsNearEnd = projection.at.km < NIGHT_END_KM || projection.at.km > lastKm - NIGHT_END_KM;
  const onRoute = projection.offRoadKm <= NIGHT_SAME_TOWN_KM;
  // A town far beyond an end meets the road there too, yet a route passing it reaches it well
  // clear of that end, so off the road only a town near the end itself is refused.
  const nearAnEnd = [route.points[0], route.points.at(-1)].some(
    (end) => end !== undefined && haversineKm(end, place) <= NIGHT_END_KM,
  );
  if (meetsNearEnd && (onRoute || nearAnEnd)) return "atEnd";
  if (onRoute) return "onRoute";
  if (vias.length !== viaCount) return "unplaceable";
  return viasFull(viaCount) ? "full" : "offRoute";
}

/** Whether a night at a stop other than `rowIndex` already stands for `place` on the pass a night
 * there would be on, or one set aside is stored there: on a route passing a town twice, the
 * other pass's night is no reason to drop this one. */
export function chosenOnSamePass(
  planned: Pick<PlannedStops, "stops" | "nights" | "setAside">,
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  place: City,
  rowIndex: number,
): boolean {
  const projection = nightOnRoute(route, vias, searchedNight(route, vias, place));
  const onSamePass = (stop: Stop) =>
    !projection ||
    Math.abs(stop.km - projection.at.km) <= NIGHT_SAME_TOWN_KM + projection.offRoadKm;
  return (
    planned.nights.some((index) => {
      const stop = planned.stops[index];
      return (
        index !== rowIndex && stop !== undefined && standsForNight(stop, place) && onSamePass(stop)
      );
    }) || planned.setAside.some(({ night }) => sameStoredSpot(night.place, place))
  );
}

/** The trip's nights with those ending the day at stop `rowIndex` swapped for one at `place`, a
 * place on the route: no place to pass is added, so nothing is searched. A place another stop's
 * night already stands for (`chosenElsewhere`) gets no second night. */
export function nightsOnRoute(
  nights: TripNight[],
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  place: City,
  ends: NightEnd[],
  rowIndex: number,
  chosenElsewhere: boolean,
): TripNight[] {
  const kept = nightsWithout(nights, ends, rowIndex);
  return chosenElsewhere ? kept : [...kept, searchedNight(route, vias, place)];
}

/** The trip passing `place` and spending a night there instead of at stop `rowIndex`, built on
 * the settings shown (`current`), so nothing still on its way is put back. The place goes
 * among the places to pass where it meets the route. Each night gets the stretch it will be on:
 * the number of places passed before it, counted whether or not the route turns back now, as
 * the new place may itself turn the route back. Null when the route can't tell where the place
 * goes, or the trip can pass no more places (see `sleepElsewhereKind`). */
export function sleepElsewhereTrip(
  current: TripSettings,
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  place: City,
  ends: NightEnd[],
  rowIndex: number,
): TripSettings | null {
  const projection = placeOnRoute(route, vias, place);
  // The insert index counts the route's places to pass, so it holds only when it shows them all.
  if (!projection || vias.length !== current.vias.length || viasFull(vias.length)) return null;
  const insertKm = projection.at.km;
  const at = viaInsertIndex(vias, insertKm);
  const kms = [...vias.map((via) => via.at.km), insertKm];
  const onRouteNights: { night: TripNight; km: number }[] = [
    { night: { place, leg: at }, km: insertKm },
  ];
  const setAside: TripNight[] = [];
  const others = nightsWithout(current.nights, ends, rowIndex).filter(
    (night) => !sameStoredSpot(night.place, place),
  );
  for (const night of others) {
    const projection = nightOnRoute(route, vias, night);
    if (projection && projection.offRoadKm <= NIGHT_OFF_ROUTE_KM) {
      const leg = kms.filter((km) => km < projection.at.km).length;
      onRouteNights.push({ night: { ...night, leg }, km: projection.at.km });
    } else {
      setAside.push(night.leg > at ? { ...night, leg: night.leg + 1 } : night);
    }
  }
  return {
    ...current,
    vias: current.vias.toSpliced(at, 0, place),
    nights: [...onRouteNights.sort((a, b) => a.km - b.km).map(({ night }) => night), ...setAside],
    route: 0,
  };
}
