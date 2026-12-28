import { ferryAt, pointAtSeconds } from "@/routing/geometry";
import type { RouteFerry, RoutePoint, Town } from "@/routing/types";
import { HOUR_SECONDS } from "@/shared/clock";
import { DRIVE_HOURS, type TripNight } from "@/trip/address/trip-url";
import { LATE_TOWN, OVERRUN } from "@/trip/days/timeline";
import {
  altitudeOf,
  countryAt,
  markAt,
  NIGHT_END_KM,
  NIGHT_OFF_ROUTE_KM,
  NIGHT_SAME_TOWN_KM,
  type NightEnd,
  nightOnRoute,
  ownStop,
  placedTowns,
  type SetAsideNight,
  type Stop,
  type StopsTrip,
  sameStoredSpot,
  spacedStops,
  standsForNight,
  townStop,
  townsBetween,
} from "@/trip/stops/stops";
import type { City } from "@/weather/types";

/** The km mark a day leaving `from` ends at when its hours run out at `seconds`. */
export type MarkAt = (seconds: number, from: Stop) => Stop | null;

/**
 * Where a day leaving `from` and driving `hours` ends, never past `until` (the next
 * chosen night or the end, itself among the `candidates`): the candidate nearest the hours from
 * half of them (or the last hour) to one and a half times them, whatever its size; else a km
 * mark at the hours (`markAt`), or `until` when the hours reach it or the mark is within
 * `NIGHT_END_KM` of it. The end counts only within `OVERRUN` of the hours.
 */
export function hoursNight(
  candidates: Stop[],
  from: Stop,
  hours: number,
  until: Stop,
  markAt: MarkAt,
): Stop | null {
  const fromSeconds = from.seconds;
  const target = fromSeconds + hours * HOUR_SECONDS;
  // Further on, a night short of the end splits the last day rather than stretch it.
  const endReach = fromSeconds + OVERRUN * hours * HOUR_SECONDS;
  // From halfway, or the last hour of a day under 2 h.
  const earliest = fromSeconds + Math.min(0.5 * hours, hours - 1) * HOUR_SECONDS;
  const latest = fromSeconds + LATE_TOWN * hours * HOUR_SECONDS;
  const off = (stop: Stop) => Math.abs(stop.seconds - target);
  let nearest: Stop | null = null;
  for (const stop of candidates) {
    if (stop.kind === "end" && stop.seconds > endReach) continue;
    // Another stop level with `until` would end the day there and pass over `until`.
    if (stop !== until && (stop.seconds <= fromSeconds || stop.seconds >= until.seconds)) continue;
    if (stop.seconds < earliest || stop.seconds > latest) continue;
    if (!nearest || off(stop) < off(nearest)) nearest = stop;
  }
  if (nearest) return nearest;
  if (target >= until.seconds) return until;
  const mark = markAt(target, from);
  // A mark a few km short of `until` would leave a day of minutes after it.
  return mark && until.km - mark.km < NIGHT_END_KM ? until : mark;
}

/**
 * The stops each day ends at, in route order, the end left out. Each day ends at the next of
 * the `chosen` nights when it is within a day's most driving (`DRIVE_HOURS.max`), however far
 * past the day's hours; else at the end when no chosen night comes first and it is within the
 * day's hours (+10%); else at `hoursNight`, never past that chosen night. `drive` are the hours
 * driven each day, the last repeating; without any, the chosen nights alone end the days.
 */
export function dayEnds(trip: {
  start: Stop;
  end: Stop;
  chosen: Stop[];
  candidates: Stop[];
  drive: number[];
  markAt: MarkAt;
}): Stop[] {
  const { start, end, chosen, candidates, drive, markAt } = trip;
  const last = drive.at(-1);
  const ends: Stop[] = [];
  let from = start;
  for (let day = 0; ; day += 1) {
    const next = chosen.find((stop) => stop.km > from.km);
    const driven = (stop: Stop) => stop.seconds - from.seconds;
    let night: Stop | null;
    if (last === undefined) night = next ?? null;
    else if (next && driven(next) <= DRIVE_HOURS.max * HOUR_SECONDS) night = next;
    else if (!next && driven(end) <= (drive[day] ?? last) * OVERRUN * HOUR_SECONDS) night = null;
    else night = hoursNight(candidates, from, drive[day] ?? last, next ?? end, markAt);
    if (!night || night === end || night.km <= from.km) break;
    ends.push(night);
    from = night;
  }
  return ends;
}

/** The trip's stops, planned day by day, with which of them its chosen nights end a day at. */
export interface PlannedStops {
  stops: Stop[];
  /** The indexes of the stops the chosen nights end a day at, in route order, each once. */
  nights: number[];
  /** Which stop each chosen night ends a day at. */
  ends: NightEnd[];
  /** The chosen nights that end no day, and why. */
  setAside: SetAsideNight[];
  /** The indexes of every stop a day ends at, chosen or not, in route order. */
  overnights: number[];
  /** How many days the trip would take driving `drive` instead, its nights as chosen. */
  dayCount: (drive: number[]) => number;
}

/** Why a chosen night `offRoadKm` off the route, `fromStartKm` and `toEndKm` along it from its
 * ends, ends no day; null when it does. */
function setAsideReason(
  offRoadKm: number,
  fromStartKm: number,
  toEndKm: number,
): SetAsideNight["reason"] | null {
  if (offRoadKm > NIGHT_OFF_ROUTE_KM) return "offRoute";
  if (fromStartKm < NIGHT_END_KM) return "atStart";
  return toEndKm < NIGHT_END_KM ? "atEnd" : null;
}

/**
 * The trip's stops: its start, its stops on the way, the stop each day ends at (`dayEnds`), its
 * end, and towns spread evenly between each two of those (`spacedStops`). Each chosen night ends
 * its day at a stop on the way when that stands for it, else at the town standing for it
 * nearest where it lies on the route (a town the route comes back past is placed twice), else at
 * a stop of its own, of kind "night"; a night off the route or at its ends is set aside instead,
 * so it can say why.
 */
export function planStops(
  points: RoutePoint[],
  samples: RoutePoint[],
  candidates: Town[][],
  trip: StopsTrip & { drive: number[]; nights: TripNight[]; ferries: RouteFerry[] },
): PlannedStops {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) {
    return { stops: [], nights: [], ends: [], setAside: [], overnights: [], dayCount: () => 1 };
  }
  const { vias, spacingKm, countries } = trip;
  const start = ownStop(trip.from, first, "start", countries);
  const end = ownStop(trip.to, last, "end", countries);
  const viaStops = vias.map((via, index) => ({
    via,
    stop: ownStop(via.city, via.at, "via", countries, index),
  }));
  const towns = placedTowns(points, samples, candidates, trip);
  // One stop per placed town, so a town chosen for a night is the same stop the hours may pick.
  const townStops = towns.map((placed) => townStop(placed, countries));

  const setAside: SetAsideNight[] = [];
  const chosen: { night: TripNight; stop: Stop }[] = [];
  const nightStops: Stop[] = [];
  for (const night of trip.nights) {
    const projection = nightOnRoute({ points }, vias, night);
    if (!projection) continue;
    const { at, offRoadKm } = projection;
    const reason = setAsideReason(offRoadKm, at.km - start.km, end.km - at.km);
    if (reason) {
      setAside.push({ night, reason, offRoadKm });
      continue;
    }
    // Of the stops standing for it, the pass nearest where it lies on the route.
    const near = (stop: Stop) =>
      standsForNight(stop, night.place) &&
      Math.abs(stop.km - at.km) <= NIGHT_SAME_TOWN_KM + offRoadKm;
    const nearestOf = (stops: Stop[]) =>
      stops
        .filter(near)
        .reduce<Stop | null>(
          (best, stop) =>
            !best || Math.abs(stop.km - at.km) < Math.abs(best.km - at.km) ? stop : best,
          null,
        );
    const own = nearestOf(viaStops.map(({ stop }) => stop)) ??
      nearestOf([...townStops, ...nightStops]) ?? {
        id: `night-${night.place.latitude}-${night.place.longitude}`,
        kind: "night" as const,
        name: night.place.name,
        countryCode: countryAt(countries, at.km),
        latitude: night.place.latitude,
        longitude: night.place.longitude,
        km: at.km,
        seconds: at.seconds,
        altitude: altitudeOf(at),
      };
    // Nights meeting the route at one point share a stop, as a day ends only past the last's km.
    const stop = chosen.find(({ stop: other }) => other.km === own.km)?.stop ?? own;
    if (stop.kind === "night" && !nightStops.includes(stop)) nightStops.push(stop);
    chosen.push({ night, stop });
  }

  // A night this near the start or the end would make a day of a few minutes.
  const awayFromEnds = (stop: Stop) =>
    stop.km - start.km >= NIGHT_END_KM && end.km - stop.km >= NIGHT_END_KM;
  // A town placed on a crossing (an island beside it) would end the day on board.
  const ashore = (stop: Stop) =>
    !trip.ferries.some(({ fromKm, toKm }) => fromKm < stop.km && stop.km < toKm);
  const nightCandidates = [
    ...[...townStops, ...viaStops.map(({ stop }) => stop), ...nightStops].filter(
      (stop) => awayFromEnds(stop) && ashore(stop),
    ),
    end,
  ];
  const days = {
    start,
    end,
    chosen: [...new Set(chosen.map(({ stop }) => stop))].sort((a, b) => a.km - b.km),
    candidates: nightCandidates,
    markAt: (seconds: number, from: Stop) => {
      // At the quay rather than on board; where the ferry lands for a day leaving on board, or
      // from near the quay, as stopping there would make a day of minutes.
      const ferry = ferryAt(points, trip.ferries, seconds);
      const at = !ferry
        ? seconds
        : ferry.from.km - from.km >= NIGHT_END_KM
          ? ferry.from.seconds
          : ferry.to.seconds;
      return markAt(pointAtSeconds(points, at), countries);
    },
  };
  const nightsEnd = dayEnds({ ...days, drive: trip.drive });

  const fixed = [...new Set([start, ...viaStops.map(({ stop }) => stop), ...nightsEnd, end])].sort(
    (a, b) => a.km - b.km,
  );
  const stops: Stop[] = [];
  for (const [index, stop] of fixed.entries()) {
    const previous = fixed[index - 1];
    if (previous) {
      const stretch = { fromKm: previous.km, toKm: stop.km };
      const between = townsBetween(towns, stretch.fromKm, stretch.toKm);
      stops.push(...spacedStops(points, between, stretch, spacingKm, countries));
    }
    stops.push(stop);
  }
  const ends = chosen.map(({ night, stop }) => ({ night, index: stops.indexOf(stop) }));
  const byIndex = (a: number, b: number) => a - b;
  return {
    stops,
    nights: [...new Set(ends.map(({ index }) => index))].sort(byIndex),
    ends,
    setAside,
    overnights: nightsEnd.map((stop) => stops.indexOf(stop)).sort(byIndex),
    dayCount: (drive) => dayEnds({ ...days, drive }).length + 1,
  };
}

/** Whether `place` is a night already chosen on the trip `planned`: a stop ending a day stands
 * for it, or a night set aside is there. */
export function isChosenNight(
  planned: Pick<PlannedStops, "stops" | "nights" | "setAside">,
  place: City,
): boolean {
  return (
    planned.nights.some((index) => {
      const stop = planned.stops[index];
      return stop !== undefined && standsForNight(stop, place);
    }) || planned.setAside.some(({ night }) => sameStoredSpot(night.place, place))
  );
}
