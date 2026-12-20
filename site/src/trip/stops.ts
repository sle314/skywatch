import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import {
  haversineKm,
  nearestPoint,
  pointAtKm,
  projectOnRoute,
  routeBetween,
  sampleRoute,
} from "@/routing/geometry";
import { townWorth } from "@/routing/town-size";
import type { Route, RouteCountry, RoutePoint, Town } from "@/routing/types";
import { nearestHour, type Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

/** A place along the trip that gets a forecast. */
export interface Stop {
  id: string;
  /** "start", "via" and "end" are the trip's own places, "town" one about a spacing on from the
   * last stop, "mark" a point there with no town near, named by its km. */
  kind: "start" | "via" | "end" | "town" | "mark";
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

/** A town found along a leg, where it lies on the route and how far off it. */
export interface PlacedTown {
  town: Town;
  at: RoutePoint;
  offRoadKm: number;
}

/** How far either side of the target a stop may be, as a share of the spacing. */
const WINDOW = 0.25;
/** A stop is never closer than this share of the spacing to the end of its leg, which stands
 * for it, as `sampleRoute` keeps its samples. */
const END_GAP = 1 / 3;

/**
 * The stops between a leg's ends, each about `spacingKm` past the last: the best-scoring town
 * within `WINDOW` of that target, else a km mark on it. A bigger town counts for more, so it
 * wins over a smaller one about as well placed, not one far better placed.
 */
function spacedStops(
  points: RoutePoint[],
  towns: PlacedTown[],
  leg: { fromKm: number; toKm: number },
  spacingKm: number,
  countries: RouteCountry[],
): Stop[] {
  if (spacingKm <= 0) return [];
  const radiusKm = townRadiusKm(spacingKm);
  const cutKm = leg.toKm - spacingKm * END_GAP;
  const stops: Stop[] = [];
  for (let target = leg.fromKm + spacingKm; target <= cutKm; ) {
    const lowKm = target - spacingKm * WINDOW;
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
    target = stop.km + spacingKm;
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

/**
 * The trip's stops: its start, towns about every `spacingKm` between (`spacedStops`), its stop
 * on the way, and its end. `candidates[i]` are the towns found near `samples[i + 1]`; each is
 * placed where it lies on the route. The stop on the way is a fixed stop the spacing starts
 * again from. A town is listed once, except when the route turns back at the stop on the way,
 * the one turnaround the trip knows of: then each way finds its own towns, placed on its own
 * part of the route, and the way back may list one again. A town named like one of the trip's
 * own places within a spacing of it as the crow flies is left out, as that place stands for it.
 */
export function buildStops(
  points: RoutePoint[],
  samples: RoutePoint[],
  candidates: Town[][],
  trip: {
    from: City;
    to: City;
    via?: ViaOnRoute | null;
    countries: RouteCountry[];
    spacingKm: number;
  },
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

  const viaKm = via ? Math.min(Math.max(via.at.km, first.km), last.km) : null;
  const legs =
    viaKm === null
      ? [{ fromKm: first.km, toKm: last.km }]
      : [
          { fromKm: first.km, toKm: viaKm },
          { fromKm: viaKm, toKm: last.km },
        ];
  // Without a turnaround a town belongs to the leg where the route passes it closest.
  const whole = via?.turnsBack ? null : placed(first.km, last.km);
  const legStops = legs.map((leg) => {
    const towns = whole
      ? whole.filter(({ at }) => at.km >= leg.fromKm && at.km <= leg.toKm)
      : placed(leg.fromKm, leg.toKm);
    return spacedStops(points, towns, leg, spacingKm, countries);
  });

  const [before = [], after = []] = legStops;
  return [
    place(trip.from, first, "start"),
    ...before,
    ...(via ? [place(via.city, via.at, "via")] : []),
    ...after,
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
