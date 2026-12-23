import type { LatLon, RouteFerry, RoutePoint } from "@/routing/types";

export const EARTH_RADIUS_KM = 6371.0088;
export const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The route's point nearest a place; the first of equals, so a route passing it twice gives the
 * earlier pass. */
export function nearestPoint(points: RoutePoint[], place: LatLon): RoutePoint | null {
  let nearest: RoutePoint | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const distance = haversineKm(point, place);
    if (distance < best) {
      best = distance;
      nearest = point;
    }
  }
  return nearest;
}

/** Equally good within this (km), and the same spot within this as the crow flies. */
const TIE_KM = 0.001;

/** For spots the route passes in order, one index into `line` each, never going back, that
 * together lie nearest their spots (the least total distance), so a route passing a spot twice
 * gives each pass to the spot it belongs to. Of equally good points, a spot takes the first when
 * a later spot is the same place, else the last, as a route can pass a spot before reaching it. */
export function nearestInOrder(line: LatLon[], spots: LatLon[]): number[] {
  if (line.length === 0) return [];
  // totals[i][k]: the least total for spots 0 to i with spot i at point k.
  const totals: number[][] = [];
  for (const spot of spots) {
    const previous = totals.at(-1);
    let leastBefore = Number.POSITIVE_INFINITY;
    totals.push(
      line.map((point, k) => {
        if (previous) leastBefore = Math.min(leastBefore, previous[k] ?? leastBefore);
        return haversineKm(point, spot) + (previous ? leastBefore : 0);
      }),
    );
  }
  const indices: number[] = [];
  let limit = line.length - 1;
  for (let i = spots.length - 1; i >= 0; i -= 1) {
    const row = totals[i] ?? [];
    const spot = spots[i];
    let least = Number.POSITIVE_INFINITY;
    for (let k = 0; k <= limit; k += 1) least = Math.min(least, row[k] ?? least);
    const repeated =
      spot !== undefined && spots.slice(i + 1).some((later) => haversineKm(later, spot) < TIE_KM);
    const good = (k: number) => (row[k] ?? Number.POSITIVE_INFINITY) <= least + TIE_KM;
    let chosen = repeated ? 0 : limit;
    while (!good(chosen)) chosen += repeated ? 1 : -1;
    indices[i] = chosen;
    limit = chosen;
  }
  return indices;
}

/** Every point at least `stepKm` past the last one kept, plus the first and the last. */
export function thinPoints(points: RoutePoint[], stepKm: number): RoutePoint[] {
  const last = points.at(-1);
  if (!last || points.length < 3) return points;
  const kept: RoutePoint[] = [];
  for (const point of points.slice(0, -1)) {
    const previous = kept.at(-1);
    if (!previous || point.km - previous.km >= stepKm) kept.push(point);
  }
  kept.push(last);
  return kept;
}

const lerp = (from: number, to: number, share: number) => from + (to - from) * share;

/** The altitude `share` of the way from one point to the next, as a property to spread into a
 * point: none when either lacks one. */
function lerpAltitude(before: RoutePoint, after: RoutePoint, share: number) {
  return before.altitude === undefined || after.altitude === undefined
    ? {}
    : { altitude: lerp(before.altitude, after.altitude, share) };
}

/** Like `lerp` for longitudes, the short way round: across the antimeridian, not through 0°. */
function lerpLongitude(from: number, to: number, share: number): number {
  // Both stay positive before `%`, as longitudes lie within ±180°.
  const difference = ((to - from + 540) % 360) - 180;
  return ((from + difference * share + 540) % 360) - 180;
}

/** Where a place lies along the route, and how far off it. */
export interface Projection {
  at: RoutePoint;
  offRoadKm: number;
}

/** The point nearest `place` on the route's nearest segment, its km and time interpolated
 * between the segment's ends; the first of equals. Measured on a flat map around the place,
 * which is near enough over the few km that matter. */
export function projectOnRoute(points: RoutePoint[], place: LatLon): Projection | null {
  const first = points[0];
  if (!first) return null;
  const kmPerDegree = (EARTH_RADIUS_KM * Math.PI) / 180;
  const kmPerDegreeEast = kmPerDegree * Math.cos(radians(place.latitude));
  // Km east and north of the place, the short way round the antimeridian.
  const east = (point: LatLon) =>
    (((point.longitude - place.longitude + 540) % 360) - 180) * kmPerDegreeEast;
  const north = (point: LatLon) => (point.latitude - place.latitude) * kmPerDegree;
  let best = { index: 0, share: 0, squared: Number.POSITIVE_INFINITY };
  let x0 = east(first);
  let y0 = north(first);
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    if (!point) continue;
    const x1 = east(point);
    const y1 = north(point);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = dx * dx + dy * dy;
    const share = length > 0 ? Math.min(1, Math.max(0, -(x0 * dx + y0 * dy) / length)) : 0;
    const squared = (x0 + share * dx) ** 2 + (y0 + share * dy) ** 2;
    if (squared < best.squared) best = { index, share, squared };
    x0 = x1;
    y0 = y1;
  }
  const after = points[best.index] ?? first;
  const before = points[best.index - 1] ?? after;
  const { share } = best;
  const at = {
    latitude: lerp(before.latitude, after.latitude, share),
    longitude: lerpLongitude(before.longitude, after.longitude, share),
    km: lerp(before.km, after.km, share),
    seconds: lerp(before.seconds, after.seconds, share),
    ...lerpAltitude(before, after, share),
  };
  return { at, offRoadKm: haversineKm(at, place) };
}

/** By binary search, as a route holds a point per km. */
function lastIndexAtOrBefore(points: RoutePoint[], km: number): number {
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.km ?? 0) <= km) low = middle;
    else high = middle;
  }
  return low;
}

/** Where the route is `km` from the start, between its points; clamped to the route's ends. */
export function pointAtKm(points: RoutePoint[], km: number): RoutePoint | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  if (km <= first.km) return first;
  if (km >= last.km) return last;
  const low = lastIndexAtOrBefore(points, km);
  const before = points[low] ?? first;
  const after = points[low + 1] ?? last;
  const span = after.km - before.km;
  const share = span > 0 ? (km - before.km) / span : 0;
  return {
    latitude: lerp(before.latitude, after.latitude, share),
    longitude: lerpLongitude(before.longitude, after.longitude, share),
    km,
    seconds: lerp(before.seconds, after.seconds, share),
    ...lerpAltitude(before, after, share),
  };
}

/** Where the route is `seconds` of driving from the start, between its points; clamped to the
 * route's ends. A stretch of equal seconds answers its first point. */
export function pointAtSeconds(points: RoutePoint[], seconds: number): RoutePoint | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  if (seconds <= first.seconds) return first;
  if (seconds >= last.seconds) return last;
  // The first point at or past `seconds`, by binary search.
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.seconds ?? 0) < seconds) low = middle;
    else high = middle;
  }
  const before = points[low] ?? first;
  const after = points[high] ?? last;
  if (after.seconds === seconds) return after;
  const share = (seconds - before.seconds) / (after.seconds - before.seconds);
  return {
    latitude: lerp(before.latitude, after.latitude, share),
    longitude: lerpLongitude(before.longitude, after.longitude, share),
    km: lerp(before.km, after.km, share),
    seconds,
    ...lerpAltitude(before, after, share),
  };
}

/** The ferry the route is on `seconds` of driving from the start, from where it boards to where
 * it lands; null when on a road, or at either end of a crossing. */
export function ferryAt(
  points: RoutePoint[],
  ferries: RouteFerry[],
  seconds: number,
): { from: RoutePoint; to: RoutePoint } | null {
  const at = pointAtSeconds(points, seconds);
  const ferry = at && ferries.find(({ fromKm, toKm }) => fromKm < at.km && at.km < toKm);
  if (!ferry) return null;
  const from = pointAtKm(points, ferry.fromKm);
  const to = pointAtKm(points, ferry.toKm);
  return from && to ? { from, to } : null;
}

/** Each ferry's crossing in seconds of driving from the start, from boarding to landing. */
export function ferrySpans(
  points: RoutePoint[],
  ferries: RouteFerry[],
): { fromSeconds: number; toSeconds: number }[] {
  return ferries.flatMap(({ fromKm, toKm }) => {
    const from = pointAtKm(points, fromKm);
    const to = pointAtKm(points, toKm);
    return from && to ? [{ fromSeconds: from.seconds, toSeconds: to.seconds }] : [];
  });
}

/** The route from `fromKm` to `toKm`, its ends interpolated and clamped to the route's. */
export function routeBetween(points: RoutePoint[], fromKm: number, toKm: number): RoutePoint[] {
  const start = pointAtKm(points, fromKm);
  const end = pointAtKm(points, toKm);
  if (!start || !end) return [];
  const inside = points
    .slice(lastIndexAtOrBefore(points, fromKm), lastIndexAtOrBefore(points, toKm) + 1)
    .filter((point) => point.km > start.km && point.km < end.km);
  return [start, ...inside, end];
}

/** Points every `spacingKm` along the route, the start and end always among them. A regular
 * point closer to the end than a third of the spacing is dropped, as the end stands for it. */
export function sampleRoute(points: RoutePoint[], spacingKm: number): RoutePoint[] {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || spacingKm <= 0) return [];
  if (points.length === 1) return [first];
  const samples: RoutePoint[] = [first];
  for (let km = first.km + spacingKm; km < last.km - spacingKm / 3; km += spacingKm) {
    const point = pointAtKm(points, km);
    if (point) samples.push(point);
  }
  samples.push(last);
  return samples;
}

/** The route's highest point from `fromKm` to `toKm`, its ends interpolated, with its km; null
 * when the points there carry no altitude. */
export function highestBetween(
  points: RoutePoint[],
  fromKm: number,
  toKm: number,
): { altitude: number; km: number } | null {
  let top: { altitude: number; km: number } | null = null;
  for (const point of routeBetween(points, fromKm, toKm)) {
    if (point.altitude !== undefined && (!top || point.altitude > top.altitude)) {
      top = { altitude: point.altitude, km: point.km };
    }
  }
  return top;
}
