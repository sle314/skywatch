import { thinPoints } from "@/routing/geometry";
import type { RoutePoint } from "@/routing/types";

/** How far apart along the road the route's heights are asked: close enough that a pass's top
 * is missed by at most about 1.5 km of road. */
export const HEIGHT_STEP_KM = 3;

/** The most points one route asks the height of: 3 Elevation API requests, as Open-Meteo may count
 * each point against the viewer's free limit. */
export const MAX_HEIGHT_SAMPLES = 300;

/** The route's points to ask the height of: the first, the last, and one every `HEIGHT_STEP_KM`
 * between, spread further on a route too long for `MAX_HEIGHT_SAMPLES` at that step. */
export function heightSamples(points: RoutePoint[]): RoutePoint[] {
  const lengthKm = points.at(-1)?.km ?? 0;
  return thinPoints(points, Math.max(HEIGHT_STEP_KM, lengthKm / (MAX_HEIGHT_SAMPLES - 2)));
}

/** `points` with altitudes, to the metre: a sample's its own `heights` entry, and a point between
 * two samples its share of the way from one height to the other; a sample whose height is
 * unknown (null) is passed over, as if it hadn't been asked. */
export function withHeights(
  points: RoutePoint[],
  samples: RoutePoint[],
  heights: (number | null)[],
): RoutePoint[] {
  const known = samples.flatMap((sample, index) => {
    const altitude = heights[index];
    return altitude === undefined || altitude === null ? [] : [{ km: sample.km, altitude }];
  });
  if (known.length === 0) return points;
  let next = 0;
  return points.map((point) => {
    while (next < known.length - 1 && (known[next]?.km ?? 0) < point.km) next += 1;
    const after = known[next];
    const before = known[Math.max(0, next - 1)];
    if (!after || !before) return point;
    const span = after.km - before.km;
    const share = span > 0 ? Math.min(1, Math.max(0, (point.km - before.km) / span)) : 1;
    return {
      ...point,
      altitude: Math.round(before.altitude + (after.altitude - before.altitude) * share),
    };
  });
}
