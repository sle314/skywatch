import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import {
  haversineKm,
  nearestPoint,
  type Projection,
  pointAtKm,
  projectOnRoute,
  routeBetween,
  sampleRoute,
} from "@/routing/geometry";
import { townWorth } from "@/routing/town-size";
import type { LatLon, Route, RouteCountry, RoutePoint, Town } from "@/routing/types";
import type { TripNight } from "@/trip/trip-url";
import { nearestHour, type Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

/** A place along the trip that gets a forecast. */
export interface Stop {
  id: string;
  /** "start", "via" and "end" are the trip's own places, "town" one about a spacing on from the
   * last stop, "mark" a point there with no town near, named by its km, "night" a place chosen
   * to spend a night at that no other stop stands for. */
  kind: "start" | "via" | "end" | "town" | "mark" | "night";
  name: string;
  /** The country the route is in there, ISO 3166-1 alpha-2 ("" unknown). */
  countryCode: string;
  latitude: number;
  longitude: number;
  /** Along the route from the start. */
  km: number;
  /** Driving time from the start. */
  seconds: number;
}

/** How far from a sample point a town may be. */
export function townRadiusKm(spacingKm: number): number {
  return Math.min(spacingKm / 2, 15);
}

/** How far apart the points asked about for towns are: a quarter of the spacing, so a town a
 * little off a stop's mark is found, but close enough that the lookup circles always overlap,
 * as the radius stops growing at 15 km. */
export function sampleStepKm(spacingKm: number): number {
  return Math.min(spacingKm / 4, 1.8 * townRadiusKm(spacingKm));
}

/** The route's points every `sampleStepKm`, spaced wider when a route is so long that the points
 * between its ends would be more than the town lookup takes. */
export function tripSamples(points: RoutePoint[], spacingKm: number): RoutePoint[] {
  const lengthKm = (points.at(-1)?.km ?? 0) - (points[0]?.km ?? 0);
  return sampleRoute(points, Math.max(sampleStepKm(spacingKm), lengthKm / (MAX_TOWN_SAMPLES + 1)));
}

/** The country the route is in `km` from the start. */
export function countryAt(countries: RouteCountry[], km: number): string {
  return countries.findLast((country) => country.fromKm <= km)?.code ?? countries[0]?.code ?? "";
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** How far along the route either side of the stop on the way its shape is judged. */
const TURN_WINDOW_KM = 10;
/** Closer than this, the route's points either side of the stop on the way mean it turned back:
 * a route passing straight through has them about twice the window apart. Judged by shape, not
 * heading, so a loop or roundabout at the turnaround still counts. */
const TURNED_BACK_KM = 10;

/** Where the route meets its stop on the way, and whether it turns back there. */
export interface ViaOnRoute {
  city: City;
  at: RoutePoint;
  turnsBack: boolean;
}

/** The stop on the way on `route`: where the provider says the route reaches it, else the
 * route's point nearest it. */
export function viaOnRoute(route: Pick<Route, "points" | "via">, city: City): ViaOnRoute | null {
  const reached = route.via ? pointAtKm(route.points, route.via.km) : null;
  const at =
    reached && route.via
      ? { ...reached, seconds: route.via.seconds }
      : nearestPoint(route.points, city);
  if (!at) return null;
  // Clamped to the route's ends.
  const before = pointAtKm(route.points, at.km - TURN_WINDOW_KM);
  const after = pointAtKm(route.points, at.km + TURN_WINDOW_KM);
  const turnsBack =
    before !== null && after !== null && haversineKm(before, after) < TURNED_BACK_KM;
  return { city, at, turnsBack };
}

/** The point of `route` nearest a chosen night: on a route that turns back at its stop on the
 * way, on the way the night was chosen on (`back`), as such a route passes some places twice. */
export function nightOnRoute(
  route: Pick<Route, "points">,
  via: ViaOnRoute | null,
  night: TripNight,
): Projection | null {
  if (!via?.turnsBack) return projectOnRoute(route.points, night.place);
  const first = route.points[0]?.km ?? 0;
  const last = route.points.at(-1)?.km ?? 0;
  const leg = night.back
    ? routeBetween(route.points, via.at.km, last)
    : routeBetween(route.points, first, via.at.km);
  return projectOnRoute(leg, night.place);
}

/** Farther than this off the route, a chosen night is set aside, as it lies on another road. */
export const NIGHT_OFF_ROUTE_KM = 25;
/** Nearer than this along the route to the start or the end, a chosen night is set aside: the
 * trip starts or ends there. A fixed distance, so changing the spacing never sets one aside. */
export const NIGHT_END_KM = 10;
/** A stop named like a chosen night this near it as the crow flies is that place: a place found
 * by search has slightly other coordinates than the town list's. */
const NIGHT_SAME_TOWN_KM = 5;

/** A chosen night and the stop (its index) whose day it ends. */
export interface NightEnd {
  night: TripNight;
  index: number;
}

/** A chosen night that doesn't end a day, and why. */
export interface SetAsideNight {
  night: TripNight;
  reason: "offRoute" | "atStart" | "atEnd";
  /** How far off the route it is. */
  offRoadKm: number;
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

/** Whether a night can be spent at a stop: not at the trip's ends, nor at a km mark, whose name
 * is made up and moves with the spacing. */
export const holdsNight = (stop: Stop) =>
  stop.kind === "town" || stop.kind === "via" || stop.kind === "night";

/** Whether a stop is where a chosen night was stored from (its coordinates as the address keeps
 * them) or a town of the same name beside it. */
function standsForNight(stop: Stop, place: City): boolean {
  if (!holdsNight(stop)) return false;
  return (
    sameStoredSpot(stop, place) ||
    (sameName(stop.name, place.name) && haversineKm(stop, place) <= NIGHT_SAME_TOWN_KM)
  );
}

/** Whether two spots are the same as the address keeps coordinates, to five decimals. */
function sameStoredSpot(a: LatLon, b: LatLon): boolean {
  const stored = (value: number) => Math.round(value * 100_000);
  return stored(a.latitude) === stored(b.latitude) && stored(a.longitude) === stored(b.longitude);
}

/** Whether `place` is a night already chosen on the trip `placed` (as `withNights` answers it):
 * a stop ending a day stands for it, or a night set aside is there. */
export function isChosenNight(
  placed: Pick<ReturnType<typeof withNights>, "stops" | "nights" | "setAside">,
  place: City,
): boolean {
  return (
    placed.nights.some((index) => {
      const stop = placed.stops[index];
      return stop !== undefined && standsForNight(stop, place);
    }) || placed.setAside.some(({ night }) => sameStoredSpot(night.place, place))
  );
}

/** The stop a chosen night's place is listed as: of the stops standing for it, the pass nearest
 * where it lies on the route (`km`, `offRoadKm` off it), as a town the route comes back past is
 * listed twice; none when no pass is that near, as a town listed only on the other pass. */
function nightStopIndex(
  stops: Stop[],
  place: City,
  { km, offRoadKm }: { km: number; offRoadKm: number },
): number | null {
  let best: number | null = null;
  stops.forEach((stop, index) => {
    if (!standsForNight(stop, place)) return;
    if (Math.abs(stop.km - km) > NIGHT_SAME_TOWN_KM + offRoadKm) return;
    const nearer = best === null || Math.abs(stop.km - km) < Math.abs((stops[best]?.km ?? 0) - km);
    if (nearer) best = index;
  });
  return best;
}

/**
 * The stops with the trip's chosen nights: each ends its day at the stop that stands for it,
 * or at a stop of its own, of kind "night", where it lies on the route. `nights` are the stops'
 * indexes ending a day, in route order, each once, and `ends` which night each stands for; a
 * night off the route or at its ends is set aside instead, so it can say why.
 */
export function withNights(
  stops: Stop[],
  route: Pick<Route, "points" | "countries">,
  via: ViaOnRoute | null,
  nights: TripNight[],
): { stops: Stop[]; nights: number[]; ends: NightEnd[]; setAside: SetAsideNight[] } {
  const startKm = stops[0]?.km ?? 0;
  const endKm = stops.at(-1)?.km ?? 0;
  const setAside: SetAsideNight[] = [];
  const chosen: { night: TripNight; stop: Stop }[] = [];
  const all = [...stops];
  for (const night of nights) {
    const projection = nightOnRoute(route, via, night);
    if (!projection) continue;
    const { at, offRoadKm } = projection;
    const reason = setAsideReason(offRoadKm, at.km - startKm, endKm - at.km);
    if (reason) {
      setAside.push({ night, reason, offRoadKm });
      continue;
    }
    const index = nightStopIndex(all, night.place, { km: at.km, offRoadKm });
    if (index !== null) {
      const stop = all[index];
      if (stop) chosen.push({ night, stop });
      continue;
    }
    const { place } = night;
    const stop: Stop = {
      id: `night-${place.latitude}-${place.longitude}`,
      kind: "night",
      name: place.name,
      countryCode: countryAt(route.countries, at.km),
      latitude: place.latitude,
      longitude: place.longitude,
      km: at.km,
      seconds: at.seconds,
    };
    // After the stops before it, never past the end.
    const after = all.findIndex((other, position) => position > 0 && other.km > at.km);
    all.splice(after < 0 ? all.length - 1 : after, 0, stop);
    chosen.push({ night, stop });
  }
  const ends = chosen.map(({ night, stop }) => ({ night, index: all.indexOf(stop) }));
  const indexes = [...new Set(ends.map(({ index }) => index))].sort((a, b) => a - b);
  return { stops: all, nights: indexes, ends, setAside };
}

/** A town found along a leg, where it lies on the route and how far off it. */
export interface PlacedTown {
  town: Town;
  at: RoutePoint;
  offRoadKm: number;
}

/** How far either side of the target a stop may be, as a share of the spacing. */
const WINDOW = 0.25;
/** A stop is never closer than this share of the spacing to the end of its stretch, which
 * stands for it, as `sampleRoute` keeps its samples. */
const END_GAP = 1 / 3;
/** The least gap between two stops, as a share of the spacing, however the towns fall. */
const MIN_GAP = 0.5;

/**
 * The stops between two fixed points of the trip (`fromKm`, `toKm`), spread evenly. Each pass
 * counts the gaps left as the spacing fits into what is left after the stop before, rounded, so
 * every gap aims within a quarter of the spacing, and aims at an even share of it: a town placed
 * off its target doesn't push the rest out of line. Each takes the best-scoring town within
 * `WINDOW` of its target, and at least `MIN_GAP` past the stop before, else a km mark on the
 * target. A bigger town counts for more, so it wins over a smaller one about as well placed, not
 * one far better placed.
 */
export function spacedStops(
  points: RoutePoint[],
  towns: PlacedTown[],
  stretch: { fromKm: number; toKm: number },
  spacingKm: number,
  countries: RouteCountry[],
): Stop[] {
  if (spacingKm <= 0) return [];
  const { fromKm, toKm } = stretch;
  const radiusKm = townRadiusKm(spacingKm);
  const cutKm = toKm - spacingKm * END_GAP;
  const stops: Stop[] = [];
  let previousKm = fromKm;
  for (;;) {
    const gapsLeft = Math.round((toKm - previousKm) / spacingKm);
    if (gapsLeft < 2) break;
    const target = previousKm + (toKm - previousKm) / gapsLeft;
    const lowKm = Math.max(target - spacingKm * WINDOW, previousKm + spacingKm * MIN_GAP);
    const highKm = Math.min(target + spacingKm * WINDOW, cutKm);
    let best: { placed: PlacedTown; score: number; offset: number } | null = null;
    for (const placed of towns) {
      const { km } = placed.at;
      if (km < lowKm || km > highKm) continue;
      const offset = Math.abs(km - target);
      const score = townWorth(placed.town, placed.offRoadKm, radiusKm) - (2 * offset) / spacingKm;
      if (!best || score > best.score || (score === best.score && offset < best.offset)) {
        best = { placed, score, offset };
      }
    }
    const stop = best ? townStop(best.placed, countries) : markStop(points, target, countries);
    if (!stop) break;
    stops.push(stop);
    previousKm = stop.km;
  }
  return stops;
}

const townStop = ({ town, at }: PlacedTown, countries: RouteCountry[]): Stop => ({
  id: town.id,
  kind: "town",
  name: town.name,
  countryCode: countryAt(countries, at.km),
  latitude: town.latitude,
  longitude: town.longitude,
  km: at.km,
  seconds: at.seconds,
});

function markStop(points: RoutePoint[], km: number, countries: RouteCountry[]): Stop | null {
  const at = pointAtKm(points, km);
  if (!at) return null;
  return {
    id: `km-${Math.round(km)}`,
    kind: "mark",
    name: "",
    countryCode: countryAt(countries, km),
    latitude: at.latitude,
    longitude: at.longitude,
    km,
    seconds: at.seconds,
  };
}

/** What the stops are built from: the route, the points the towns were looked up around and
 * the trip's own places. */
export interface StopsTrip {
  from: City;
  to: City;
  via?: ViaOnRoute | null;
  countries: RouteCountry[];
  spacingKm: number;
}

/**
 * The towns found along the trip, in route order, each placed where it lies on the route.
 * `candidates[i]` are the towns found near `samples[i + 1]`. A town is placed once, except when
 * the route turns back at the stop on the way, the one turnaround the trip knows of: then each
 * way finds its own towns, placed on its own part of the route, and the way back may place one
 * again. A town named like one of the trip's own places within a spacing of it as the crow
 * flies is left out, as that place stands for it.
 */
export function placedTowns(
  points: RoutePoint[],
  samples: RoutePoint[],
  candidates: Town[][],
  trip: StopsTrip,
): PlacedTown[] {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) return [];
  const { via, spacingKm } = trip;
  // As the crow flies, so a namesake on a winding approach still counts as near.
  const own = [trip.from, trip.to, ...(via ? [via.city] : [])];
  const standsFor = (town: Town) =>
    own.some((city) => sameName(town.name, city.name) && haversineKm(town, city) <= spacingKm);
  const found = samples.slice(1, -1).map((sample, index) => ({
    sample,
    towns: (candidates[index] ?? []).filter((town) => !standsFor(town)),
  }));

  // The road's nearest point to a town lies within two radii of a sample that found it as the
  // crow flies; three radii of road allow for bends. On a road winding more than that the town
  // is placed at a nearer pass, still within the radius.
  const reachKm = 3 * townRadiusKm(spacingKm);
  /** The towns found from `fromKm` to `toKm`, each once, placed on the route there near the
   * samples that found it: the whole route, per town, takes too long on a long trip. */
  const placed = (fromKm: number, toKm: number): PlacedTown[] => {
    const towns = new Map<string, { town: Town; firstKm: number; lastKm: number }>();
    for (const { sample, towns: near } of found) {
      if (sample.km < fromKm || sample.km > toKm) continue;
      for (const town of near) {
        const seen = towns.get(town.id);
        if (seen) seen.lastKm = sample.km;
        else towns.set(town.id, { town, firstKm: sample.km, lastKm: sample.km });
      }
    }
    return [...towns.values()].flatMap(({ town, firstKm, lastKm }) => {
      const stretch = routeBetween(
        points,
        Math.max(fromKm, firstKm - reachKm),
        Math.min(toKm, lastKm + reachKm),
      );
      const projection = projectOnRoute(stretch, town);
      return projection ? [{ town, ...projection }] : [];
    });
  };

  // Without a turnaround a town belongs to the leg where the route passes it closest; with one,
  // each leg's towns lie in its own km range.
  const viaKm = via ? Math.min(Math.max(via.at.km, first.km), last.km) : last.km;
  const legs = via?.turnsBack
    ? [placed(first.km, viaKm), placed(viaKm, last.km)]
    : [placed(first.km, last.km)];
  return legs.flat().sort((a, b) => a.at.km - b.at.km);
}

/** The towns of `towns` placed between two fixed points, ends left out. */
export const townsBetween = (towns: PlacedTown[], fromKm: number, toKm: number) =>
  towns.filter(({ at }) => at.km > fromKm && at.km < toKm);

/**
 * The trip's stops: its start, towns spread evenly between each pair of its fixed points
 * (`spacedStops`), its stop on the way, and its end. The stop on the way is a fixed stop the
 * spacing starts again from.
 */
export function buildStops(
  points: RoutePoint[],
  samples: RoutePoint[],
  candidates: Town[][],
  trip: StopsTrip,
): Stop[] {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) return [];
  const place = (city: City, point: RoutePoint, kind: "start" | "via" | "end"): Stop => ({
    id: kind,
    kind,
    name: city.name,
    countryCode: countryAt(trip.countries, point.km),
    latitude: city.latitude,
    longitude: city.longitude,
    km: point.km,
    seconds: point.seconds,
  });
  const { via, spacingKm, countries } = trip;
  const towns = placedTowns(points, samples, candidates, trip);
  // Each leg's towns lie in its own km range, a turnaround's way back included.
  const between = (fromKm: number, toKm: number) =>
    spacedStops(points, townsBetween(towns, fromKm, toKm), { fromKm, toKm }, spacingKm, countries);
  if (!via) {
    return [
      place(trip.from, first, "start"),
      ...between(first.km, last.km),
      place(trip.to, last, "end"),
    ];
  }
  const viaKm = Math.min(Math.max(via.at.km, first.km), last.km);
  return [
    place(trip.from, first, "start"),
    ...between(first.km, viaKm),
    place(via.city, via.at, "via"),
    ...between(viaKm, last.km),
    place(trip.to, last, "end"),
  ];
}

/** From the departure to the last arrival (`arrivals`, one instant per stop). */
export function tripSpan(departure: number, arrivals: number[]): Span {
  return { from: departure, to: arrivals.at(-1) ?? departure };
}

export type WeatherAt =
  | { status: "found"; weather: TimedWeather }
  | { status: "past" }
  | { status: "beyond" }
  | { status: "missing" };

/** The last hour a stop's forecast holds, or null when it holds none. */
export const lastHour = (hours: TimedWeather[]): number | null =>
  hours.length === 0 ? null : Math.max(...hours.map((hour) => hour.time));

/** The forecast hour nearest an instant, from the hours asked over `days`: before them is
 * "past", after the last hour answered "beyond" (the forecast reaches 16 days ahead), and an
 * hour left out of the answer before then "missing". */
export function weatherAt(hours: TimedWeather[], instant: number, days: Span): WeatherAt {
  const hour = nearestHour(instant);
  if (hour < days.from) return { status: "past" };
  const weather = hours.find((entry) => entry.time === hour);
  if (weather) return { status: "found", weather };
  const last = lastHour(hours);
  return last !== null && hour < last ? { status: "missing" } : { status: "beyond" };
}

const arrivesWithin = (arrival: number | undefined, days: Span) => {
  if (arrival === undefined) return false;
  const hour = nearestHour(arrival);
  return hour >= days.from && hour <= days.to;
};

/** The stops worth a forecast: those the car reaches (at `arrivals`, one per stop) within the
 * days asked about. */
export function stopsWithin(stops: Stop[], arrivals: number[], days: Span): Stop[] {
  return stops.filter((_, index) => arrivesWithin(arrivals[index], days));
}

/** Every stop's hours, from those fetched for `stopsWithin` in its order; none for the rest. */
export function hoursByStop(
  arrivals: number[],
  days: Span,
  fetched: TimedWeather[][],
): TimedWeather[][] {
  let next = 0;
  return arrivals.map((arrival) => {
    if (!arrivesWithin(arrival, days)) return [];
    const hours = fetched[next] ?? [];
    next += 1;
    return hours;
  });
}
