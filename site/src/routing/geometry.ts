import type { LatLon, RoutePoint } from "@/routing/types";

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

/** Like `lerp` for longitudes, the short way round: across the antimeridian, not through 0°. */
function lerpLongitude(from: number, to: number, share: number): number {
  // Both stay positive before `%`, as longitudes lie within ±180°.
  const difference = ((to - from + 540) % 360) - 180;
  return ((from + difference * share + 540) % 360) - 180;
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
  };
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
