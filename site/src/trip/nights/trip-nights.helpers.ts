import { countryName } from "@/i18n/format";
import { projectOnRoute } from "@/routing/geometry";
import type { Route } from "@/routing/types";
import type { Waiting } from "@/trip/address/trip-storage";
import { DRIVE_HOURS, type TripNight, type TripSettings } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { type Places, sameSpot, sameVias } from "@/trip/places/trip-places.helpers";
import {
  legOfRoute,
  type NightEnd,
  type SetAsideNight,
  type Stop,
  type ViaOnRoute,
} from "@/trip/stops/stops";
import type { City } from "@/weather/types";

/** Where a night on leg `leg` of a trip passing `before` is among `after`'s legs: after the same
 * place to pass, when each list has it once; else a leg past the last (the night is then placed by
 * its nearest pass on the whole route), as the stretch it was chosen on can't be told. */
function legAmong(before: City[], after: City[], leg: number): number {
  if (leg === 0 || after.length === 0) return 0;
  const passed = before[leg - 1];
  if (!passed) return after.length + 1;
  const indices = (vias: City[]) =>
    vias.flatMap((city, index) => (sameSpot(city, passed) ? [index] : []));
  const [now, ...others] = indices(after);
  const once = indices(before).length === 1 && now !== undefined && others.length === 0;
  return once ? now + 1 : after.length + 1;
}

/** Leg `leg` of a trip passing `legs` places, counted from its other end; one past the last stays
 * past the last, as its stretch can't be told either way round. */
function legSwapped(leg: number, legs: number): number {
  return leg > legs ? legs + 1 : legs - leg;
}

/** The nights Find routes searches with: those of the trip they were chosen on (a kept trip
 * `waiting` for Find, else the one `shown`, whose nights may be ahead of the address's) while its
 * start and destination stay, either way round, as a new stop on the way, route or spacing keeps
 * them on the same trip; none for a new start or destination, whose route the old nights wouldn't
 * lie on. Swapped, the legs count from the other end; with other stops on the way, each night
 * keeps the stretch after the same stop, or is placed by its nearest pass when that is gone. */
export function nightsOnFind(
  draft: Places,
  waiting: Waiting | null,
  shown: Pick<TripSettings, "from" | "vias" | "to" | "nights">,
): TripSettings["nights"] {
  const trip = waiting ?? shown;
  const kept = sameSpot(draft.from, trip.from) && sameSpot(draft.to, trip.to);
  const swapped = sameSpot(draft.from, trip.to) && sameSpot(draft.to, trip.from);
  if (!kept && !swapped) return [];
  if (kept && sameVias(draft.vias, trip.vias)) return trip.nights;
  if (swapped && sameVias(draft.vias, trip.vias.toReversed())) {
    const legs = draft.vias.length;
    return trip.nights.map((night) => ({ ...night, leg: legSwapped(night.leg, legs) }));
  }
  const before = kept ? trip.vias : trip.vias.toReversed();
  const legBefore = (leg: number) => (kept ? leg : legSwapped(leg, trip.vias.length));
  return trip.nights.map((night) => ({
    ...night,
    leg: legAmong(before, draft.vias, legBefore(night.leg)),
  }));
}

/** The leg a night chosen `km` along the shown route is on: the stops on the way before it, also
 * on a route that doesn't turn back, so the night keeps its stretch once a new search does. */
export function legAt(vias: ViaOnRoute[], km: number): number {
  return vias.filter((via) => via.at.km < km).length;
}

/** The night a stop's button chooses: its name, country and spot, on the leg the stop is on. */
export function stopNight(stop: Stop, vias: ViaOnRoute[]): TripNight {
  return {
    place: {
      id: `${stop.latitude}-${stop.longitude}`,
      name: stop.name,
      country: countryName(stop.countryCode),
      latitude: stop.latitude,
      longitude: stop.longitude,
    },
    leg: legAt(vias, stop.km),
  };
}

/** Closer than this to the way out as well, a place found by search is a night on the way out. */
const NEARER_PASS_KM = 1;

/** The night a place found by search chooses: on a route that turns back at a stop on the way,
 * on the leg passing nearest the place, an earlier one winning when about as near, as a place
 * only a later leg passes would be off the earlier ones; else on the leg where the route passes
 * nearest it. */
export function searchedNight(
  route: Pick<Route, "points"> | null,
  vias: ViaOnRoute[],
  place: City,
): TripNight {
  if (!route) return { place, leg: 0 };
  if (!vias.some((via) => via.turnsBack)) {
    const projection = projectOnRoute(route.points, place);
    return { place, leg: projection ? legAt(vias, projection.at.km) : 0 };
  }
  let best: { leg: number; offRoadKm: number } | null = null;
  for (let leg = 0; leg <= vias.length; leg += 1) {
    const projection = projectOnRoute(legOfRoute(route.points, vias, leg), place);
    if (projection && (!best || projection.offRoadKm + NEARER_PASS_KM < best.offRoadKm)) {
      best = { leg, offRoadKm: projection.offRoadKm };
    }
  }
  return { place, leg: best?.leg ?? 0 };
}

/** How many more nights may be chosen: a trip keeps one per day the address keeps hours for,
 * nights set aside counted. */
export const nightsFree = (nights: TripNight[]) => Math.max(0, DRIVE_HOURS.days - nights.length);

/** Whether another night may be chosen (`nightsFree`). */
export const canAddNight = (nights: TripNight[]) => nightsFree(nights) > 0;

/** The trip's nights with those `added` at their stops: those ending a day in route order,
 * then those set aside, so the address reads in the trip's order. */
export function nightsWith(
  ends: NightEnd[],
  setAside: SetAsideNight[],
  added: NightEnd[],
): TripNight[] {
  const ordered = [...ends, ...added].sort((a, b) => a.index - b.index);
  return [...ordered.map((end) => end.night), ...setAside.map((aside) => aside.night)];
}

/** The trip's nights without those ending the day at stop `index`. */
export function nightsWithout(nights: TripNight[], ends: NightEnd[], index: number): TripNight[] {
  const dropped = new Set(ends.flatMap((end) => (end.index === index ? [end.night] : [])));
  return nights.filter((night) => !dropped.has(night));
}

/** The nights after a stop's button is pressed: its night chosen, or the nights ending the day
 * there dropped; null for a stop the plan doesn't hold. */
export function toggledNights(
  nights: TripNight[],
  placed: Pick<PlannedStops, "stops" | "nights" | "ends" | "setAside">,
  vias: ViaOnRoute[],
  index: number,
): TripNight[] | null {
  const stop = placed.stops[index];
  if (!stop) return null;
  return placed.nights.includes(index)
    ? nightsWithout(nights, placed.ends, index)
    : nightsWith(placed.ends, placed.setAside, [{ night: stopNight(stop, vias), index }]);
}
