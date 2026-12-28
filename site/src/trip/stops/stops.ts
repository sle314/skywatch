import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import {
  haversineKm,
  nearestInOrder,
  type Projection,
  pointAtKm,
  projectOnRoute,
  routeBetween,
  sampleRoute,
} from "@/routing/geometry";
import { townWorth } from "@/routing/town-size";
import type { LatLon, Route, RouteCountry, RoutePoint, Town } from "@/routing/types";
import type { TripNight } from "@/trip/address/trip-url";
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
  /** The road's height where the stop sits, in metres, null until the route's heights are in. */
  altitude: number | null;
}

/** The altitude of a point a stop is made from, null when it has none. */
export const altitudeOf = (point: RoutePoint): number | null =>
  point.altitude === undefined ? null : Math.round(point.altitude);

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

/** Where the route reaches each stop on the way: where the provider says, when it says for each,
 * else the route's points that together lie nearest them in order. */
function reachedAt(route: Pick<Route, "points" | "vias">, cities: City[]): (RoutePoint | null)[] {
  const said = route.vias?.length === cities.length ? route.vias : null;
  if (said) {
    return said.map(({ km, seconds }) => {
      const reached = pointAtKm(route.points, km);
      return reached && { ...reached, seconds };
    });
  }
  return nearestInOrder(route.points, cities).map((index) => route.points[index] ?? null);
}

/** The stops on the way on `route`, in order, each where the route reaches it and whether it
 * turns back there; empty when the route has no points. */
export function viasOnRoute(route: Pick<Route, "points" | "vias">, cities: City[]): ViaOnRoute[] {
  return reachedAt(route, cities).flatMap((at, index) => {
    const city = cities[index];
    if (!at || !city) return [];
    // Clamped to the route's ends.
    const before = pointAtKm(route.points, at.km - TURN_WINDOW_KM);
    const after = pointAtKm(route.points, at.km + TURN_WINDOW_KM);
    const turnsBack =
      before !== null && after !== null && haversineKm(before, after) < TURNED_BACK_KM;
    return [{ city, at, turnsBack }];
  });
}

/** The stretch of the route a night's `leg` names: between the stops on the way either side of
 * it, or from the start or to the end. */
export function legOfRoute(points: RoutePoint[], vias: ViaOnRoute[], leg: number): RoutePoint[] {
  const fromKm = vias[leg - 1]?.at.km ?? points[0]?.km ?? 0;
  const toKm = vias[leg]?.at.km ?? points.at(-1)?.km ?? 0;
  return routeBetween(points, fromKm, toKm);
}

/** The point of `route` nearest a chosen night, on the stretch it was chosen on (`leg`), as a
 * route that turns back or crosses itself passes some places twice. A leg the trip doesn't have,
 * or one passing the night farther than the whole route does (left from before the stops
 * changed), is no guide: then the whole route. */
export function nightOnRoute(
  route: Pick<Route, "points">,
  vias: ViaOnRoute[],
  night: TripNight,
): Projection | null {
  const whole = projectOnRoute(route.points, night.place);
  if (vias.length === 0 || night.leg > vias.length) return whole;
  const onLeg = projectOnRoute(legOfRoute(route.points, vias, night.leg), night.place);
  if (!onLeg || onLeg.offRoadKm > NIGHT_OFF_ROUTE_KM) return whole;
  if (!whole) return onLeg;
  return onLeg.offRoadKm <= whole.offRoadKm + NIGHT_SAME_TOWN_KM ? onLeg : whole;
}

/** Farther than this off the route, a chosen night is set aside, as it lies on another road. */
export const NIGHT_OFF_ROUTE_KM = 25;
/** Nearer than this along the route to the start or the end, a chosen night is set aside: the
 * trip starts or ends there. A fixed distance, so changing the spacing never sets one aside. */
export const NIGHT_END_KM = 10;
/** A stop named like a chosen night this near it as the crow flies is that place: a place found
 * by search has slightly other coordinates than the town list's. */
export const NIGHT_SAME_TOWN_KM = 5;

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

/** Whether a night can be spent at a stop: not at the trip's ends, nor at a km mark, whose name
 * is made up and moves with the spacing. */
export const holdsNight = (stop: Stop) =>
  stop.kind === "town" || stop.kind === "via" || stop.kind === "night";

/** Whether a stop is where a chosen night was stored from (its coordinates as the address keeps
 * them) or a town of the same name beside it. */
export function standsForNight(stop: Stop, place: City): boolean {
  if (!holdsNight(stop)) return false;
  return (
    sameStoredSpot(stop, place) ||
    (sameName(stop.name, place.name) && haversineKm(stop, place) <= NIGHT_SAME_TOWN_KM)
  );
}

/** Whether two spots are the same as the address keeps coordinates, to five decimals. */
export function sameStoredSpot(a: LatLon, b: LatLon): boolean {
  const stored = (value: number) => Math.round(value * 100_000);
  return stored(a.latitude) === stored(b.latitude) && stored(a.longitude) === stored(b.longitude);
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

/** The stop at a town placed on the route, in the town's own country when the data says, as a
 * town off the road may lie across a border from it. */
export const townStop = ({ town, at }: PlacedTown, countries: RouteCountry[]): Stop => ({
  id: town.id,
  kind: "town",
  name: town.name,
  countryCode: town.countryCode ?? countryAt(countries, at.km),
  latitude: town.latitude,
  longitude: town.longitude,
  km: at.km,
  seconds: at.seconds,
  altitude: altitudeOf(at),
});

function markStop(points: RoutePoint[], km: number, countries: RouteCountry[]): Stop | null {
  return markAt(pointAtKm(points, km), countries);
}

/** A km mark at `at`, a point on the route. */
export function markAt(at: RoutePoint | null, countries: RouteCountry[]): Stop | null {
  if (!at) return null;
  const { km } = at;
  return {
    id: `km-${Math.round(km)}`,
    kind: "mark",
    name: "",
    countryCode: countryAt(countries, km),
    latitude: at.latitude,
    longitude: at.longitude,
    km,
    seconds: at.seconds,
    altitude: altitudeOf(at),
  };
}

/** What the stops are built from: the route, the points the towns were looked up around and
 * the trip's own places. */
export interface StopsTrip {
  from: City;
  to: City;
  vias: ViaOnRoute[];
  countries: RouteCountry[];
  spacingKm: number;
}

/** One of the trip's own places (its start, a stop on the way or end) where the route reaches
 * it; a stop on the way's id is `via-<its place among them>`, so each is told apart. */
export const ownStop = (
  city: City,
  point: RoutePoint,
  kind: "start" | "via" | "end",
  countries: RouteCountry[],
  viaIndex = 0,
): Stop => ({
  id: kind === "via" ? `via-${viaIndex}` : kind,
  kind,
  name: city.name,
  countryCode: countryAt(countries, point.km),
  latitude: city.latitude,
  longitude: city.longitude,
  km: point.km,
  seconds: point.seconds,
  altitude: altitudeOf(point),
});

/** Whether `town` is one of the trip's own places `city`: named like it within a spacing of it
 * as the crow flies, so a namesake on a winding approach still counts as near. */
const standsForOwn = (town: Town, city: City, spacingKm: number) =>
  sameName(town.name, city.name) && haversineKm(town, city) <= spacingKm;

/**
 * The towns found along the trip, in route order, each placed where it lies on the route.
 * `candidates[i]` are the towns found near `samples[i + 1]`. A town is placed once, except when
 * the route turns back at stops on the way, the turnarounds the trip knows of: then each stretch
 * between them finds its own towns, placed on its own part of the route, and a later one may
 * place one again. A town named like one of the trip's own places within a spacing of it as the
 * crow flies is left out, as that place stands for it.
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
  const { vias, spacingKm } = trip;
  const own = [trip.from, trip.to, ...vias.map((via) => via.city)];
  const standsFor = (town: Town) => own.some((city) => standsForOwn(town, city, spacingKm));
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

  // Without a turnaround a town belongs to the leg where the route passes it closest; with them,
  // each stretch between turnarounds finds its towns in its own km range.
  const turns = vias
    .filter((via) => via.turnsBack)
    .map((via) => Math.min(Math.max(via.at.km, first.km), last.km))
    .sort((a, b) => a - b);
  const bounds = [first.km, ...turns, last.km];
  const legs = bounds.slice(1).map((toKm, index) => placed(bounds[index] ?? first.km, toKm));
  return legs.flat().sort((a, b) => a.at.km - b.at.km);
}

/** The towns of `towns` placed between two fixed points, ends left out. */
export const townsBetween = (towns: PlacedTown[], fromKm: number, toKm: number) =>
  towns.filter(({ at }) => at.km > fromKm && at.km < toKm);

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

const within = (instant: number | null | undefined, days: Span) => {
  if (instant == null) return false;
  const hour = nearestHour(instant);
  return hour >= days.from && hour <= days.to;
};

/** When the car is at each stop: reached at `arrivals`, and a night's stop left at `leaves`. */
export type StopPresence = { arrivals: number[]; leaves?: readonly (number | null)[] };

const presentWithin = ({ arrivals, leaves }: StopPresence, index: number, days: Span) =>
  within(arrivals[index], days) || within(leaves?.[index], days);

/** The stops worth a forecast: those the car reaches, or leaves after a night, within the days
 * asked about. */
export function stopsWithin(stops: Stop[], presence: StopPresence, days: Span): Stop[] {
  return stops.filter((_, index) => presentWithin(presence, index, days));
}

/** Every stop's entry, from those fetched for `stopsWithin` in its order; `none` for the rest. */
export function byStop<T>(presence: StopPresence, days: Span, fetched: T[], none: T): T[] {
  let next = 0;
  return presence.arrivals.map((_, index) => {
    if (!presentWithin(presence, index, days)) return none;
    const entry = fetched[next] ?? none;
    next += 1;
    return entry;
  });
}
