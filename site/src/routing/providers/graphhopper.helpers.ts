import { alpha2 } from "@/routing/countries";
import { haversineKm, thinPoints } from "@/routing/geometry";
import type {
  LatLon,
  Route,
  RouteCountry,
  RouteFerry,
  RoutePoint,
  RouteRoad,
} from "@/routing/types";
import { isRecord } from "@/shared/json";

// GraphHopper's request and answer, turned into the app's own routes. Nothing outside this
// adapter knows these shapes.

export const GRAPHHOPPER_URL = "https://graphhopper.com/api/1/route";

/** Kilometres between the points kept of a route, which arrives with one every few metres. */
const POINT_STEP_KM = 1;
/** Shorter stretches of a numbered road don't name the route. */
const MIN_ROAD_KM = 1;

/** The request body. GraphHopper offers alternative routes only between two points. */
export function routeRequestBody(points: LatLon[], alternatives: number) {
  const body: Record<string, unknown> = {
    points: points.map((point) => [point.longitude, point.latitude]),
    profile: "car",
    points_encoded: false,
    // Only to find where the route reaches a stop on the way; they cost no extra credits.
    instructions: true,
    // `road_environment` marks the ferries, so a day's drive never ends on board.
    details: ["time", "distance", "street_ref", "country", "road_environment"],
  };
  if (points.length === 2 && alternatives > 1) {
    body.algorithm = "alternative_route";
    body["alternative_route.max_paths"] = alternatives;
    body["alternative_route.max_weight_factor"] = 1.4;
    body["alternative_route.max_share_factor"] = 0.6;
  }
  return body;
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** One entry of a path detail: its value from one index into the points to another. */
type Interval = [from: number, to: number, value: unknown];

function intervals(details: unknown, name: string, count: number): Interval[] {
  const list = isRecord(details) ? details[name] : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry: unknown): Interval[] => {
    if (!Array.isArray(entry)) return [];
    const [from, to, value] = entry;
    if (!isNumber(from) || !isNumber(to) || from < 0 || to >= count || to < from) return [];
    return [[from, to, value]];
  });
}

/** Spreads each interval's number over its segments in proportion to their length. Segment i runs
 * from point i to point i + 1; segments no interval covers keep `fallback`. */
function perSegment(lengths: number[], entries: Interval[], fallback: number[]): number[] {
  const values = [...fallback];
  for (const [from, to, value] of entries) {
    if (!isNumber(value) || to === from) continue;
    const span = lengths.slice(from, to);
    const total = span.reduce((sum, length) => sum + length, 0);
    span.forEach((length, offset) => {
      values[from + offset] = total > 0 ? (value * length) / total : value / span.length;
    });
  }
  return values;
}

const running = (values: number[]) => {
  let sum = 0;
  return [0, ...values.map((value) => (sum += value))];
};

const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

function coordinates(path: Record<string, unknown>): LatLon[] {
  const line = isRecord(path.points) ? path.points.coordinates : null;
  if (!Array.isArray(line)) return [];
  return line.flatMap((pair: unknown) => {
    if (!Array.isArray(pair) || !isNumber(pair[0]) || !isNumber(pair[1])) return [];
    return [{ latitude: pair[1], longitude: pair[0] }];
  });
}

/** GraphHopper's instruction sign for reaching a stop on the way. */
const REACHED_VIA = 5;

/** The index into the path's points where an instruction says it reached the stop on the way. */
function viaInstructionIndex(path: Record<string, unknown>, count: number): number | null {
  if (!Array.isArray(path.instructions)) return null;
  for (const instruction of path.instructions) {
    if (!isRecord(instruction) || instruction.sign !== REACHED_VIA) continue;
    const from = Array.isArray(instruction.interval) ? instruction.interval[0] : null;
    if (isNumber(from) && from >= 0 && from < count) return from;
  }
  return null;
}

/** The index of the path's point nearest the middle waypoint GraphHopper snapped the stop on
 * the way to; the last of equally near points, as a route can pass the spot before reaching it. */
function snappedViaIndex(path: Record<string, unknown>, line: LatLon[]): number | null {
  const waypoints = coordinates({ points: path.snapped_waypoints });
  const via = waypoints.length === 3 ? waypoints[1] : undefined;
  if (!via) return null;
  let nearest = 0;
  line.forEach((point, i) => {
    if (haversineKm(point, via) <= haversineKm(line[nearest] ?? point, via)) nearest = i;
  });
  return nearest;
}

/** Where the route reaches its stop on the way: from its instructions, else from where the stop
 * was snapped to the path. */
function viaOf(
  path: Record<string, unknown>,
  line: LatLon[],
  km: number[],
  seconds: number[],
): Route["via"] {
  const index = viaInstructionIndex(path, line.length) ?? snappedViaIndex(path, line);
  if (index === null) return undefined;
  return { km: round(km[index] ?? 0, 2), seconds: Math.round(seconds[index] ?? 0) };
}

function roadsOf(entries: Interval[], km: number[]): RouteRoad[] {
  const roads = new Map<string, number>();
  for (const [from, to, value] of entries) {
    if (typeof value !== "string") continue;
    const length = (km[to] ?? 0) - (km[from] ?? 0);
    for (const name of value.split(/[;,]/)) {
      const trimmed = name.trim();
      if (trimmed) roads.set(trimmed, (roads.get(trimmed) ?? 0) + length);
    }
  }
  return [...roads]
    .filter(([, length]) => length >= MIN_ROAD_KM)
    .map(([name, length]) => ({ name, km: round(length, 1) }));
}

function countriesOf(entries: Interval[], km: number[]): RouteCountry[] {
  const countries: RouteCountry[] = [];
  for (const [from, , value] of entries) {
    const code = typeof value === "string" ? alpha2(value) : null;
    if (code && countries.at(-1)?.code !== code) {
      countries.push({ code, fromKm: round(km[from] ?? 0, 1) });
    }
  }
  return countries;
}

/** The stretches marked ferry, those meeting end to end joined. */
function ferriesOf(entries: Interval[], km: number[]): RouteFerry[] {
  const ferries: RouteFerry[] = [];
  for (const [from, to, value] of entries) {
    if (typeof value !== "string" || value.toLowerCase() !== "ferry" || to === from) continue;
    const fromKm = round(km[from] ?? 0, 2);
    const toKm = round(km[to] ?? 0, 2);
    const last = ferries.at(-1);
    if (last?.toKm === fromKm) last.toKm = toKm;
    else ferries.push({ fromKm, toKm });
  }
  return ferries;
}

function routeOf(path: unknown, index: number): Route | null {
  if (!isRecord(path)) return null;
  const { distance, time } = path;
  if (!isNumber(distance) || !isNumber(time)) return null;
  const line = coordinates(path);
  if (line.length < 2) return null;
  const lengths = line.slice(1).map((point, i) => haversineKm(line[i] ?? point, point));
  const count = line.length;
  const segmentMetres = perSegment(
    lengths,
    intervals(path.details, "distance", count),
    lengths.map((length) => length * 1000),
  );
  const totalLength = lengths.reduce((sum, length) => sum + length, 0);
  const segmentMilliseconds = perSegment(
    lengths,
    intervals(path.details, "time", count),
    // Without time details, time is spread over the route by distance.
    lengths.map((length) => (totalLength > 0 ? time * (length / totalLength) : 0)),
  );
  const km = running(segmentMetres).map((value) => value / 1000);
  const seconds = running(segmentMilliseconds).map((value) => value / 1000);
  const points: RoutePoint[] = line.map((point, i) => ({
    latitude: round(point.latitude, 5),
    longitude: round(point.longitude, 5),
    km: round(km[i] ?? 0, 2),
    seconds: Math.round(seconds[i] ?? 0),
  }));
  const via = viaOf(path, line, km, seconds);
  return {
    id: String(index),
    distanceKm: round(distance / 1000, 1),
    durationSeconds: Math.round(time / 1000),
    points: thinPoints(points, POINT_STEP_KM),
    roads: roadsOf(intervals(path.details, "street_ref", count), km),
    countries: countriesOf(intervals(path.details, "country", count), km),
    ferries: ferriesOf(intervals(path.details, "road_environment", count), km),
    ...(via ? { via } : {}),
  };
}

/** The routes in a GraphHopper answer, or null when it isn't one. */
export function parseRoutes(json: unknown): Route[] | null {
  if (!isRecord(json) || !Array.isArray(json.paths)) return null;
  const routes = json.paths.map(routeOf);
  return routes.every((route) => route !== null) && routes.length > 0 ? routes : null;
}
