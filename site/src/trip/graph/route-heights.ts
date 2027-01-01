import type { RoutePoint } from "@/routing/types";
import type { Outcome } from "@/shared/loaded.helpers";
import { type KeyStorage, pageStorage } from "@/shared/page-storage";
import { keepHeights, keptHeights, loadKeptHeights } from "@/trip/graph/kept-heights";
import { heightSamples, withHeights } from "@/trip/graph/route-heights.helpers";
import { fetchElevations } from "@/weather/open-meteo";

// A road's heights never change, so a full answer is kept in the browser for good (and here for
// the session, saving the read); a failure, or an answer missing some heights, is not kept, so a
// retry asks.
const known = new WeakMap<RoutePoint[], RoutePoint[]>();
// Routes whose heights this session asked and wasn't refused, loading or answered in part: each
// request already counts against the viewer's limit, so unticking Altitude keeps their answer.
const asked = new WeakSet<RoutePoint[]>();

/** The route's heights this page already worked out, the same array each time, or undefined. */
export const peekRouteHeights = (points: RoutePoint[]) => known.get(points);

/** The route's `points` with their altitudes, from Open-Meteo's heights at `heightSamples`. */
export async function loadRouteHeights(
  points: RoutePoint[],
  signal?: AbortSignal,
  storage: KeyStorage | null = pageStorage(),
): Promise<Outcome<RoutePoint[], "unavailable">> {
  const seen = known.get(points);
  if (seen) return { ok: true, value: seen };
  const samples = heightSamples(points);
  const kept = loadKeptHeights(samples, storage);
  if (kept) {
    return { ok: true, value: remember(points, withHeights(points, samples, kept)) };
  }
  asked.add(points);
  const fetched = await fetchElevations(samples, signal);
  if (!fetched.ok) {
    asked.delete(points);
    return { ok: false, error: "unavailable" };
  }
  const value = withHeights(points, samples, fetched.value);
  if (!allKnown(fetched.value)) return { ok: true, value };
  keepHeights(samples, fetched.value, storage);
  return { ok: true, value: remember(points, value) };
}

const allKnown = (heights: (number | null)[]): heights is number[] => !heights.includes(null);

function remember(points: RoutePoint[], value: RoutePoint[]): RoutePoint[] {
  known.set(points, value);
  return value;
}

/** Whether showing the route's heights costs no new request: they are kept in the browser, or
 * this session already asked them (an answer missing some is held only by the load that asked). */
export function heightsAlreadyAsked(
  points: RoutePoint[],
  storage: KeyStorage | null = pageStorage(),
): boolean {
  return (
    known.has(points) || asked.has(points) || keptHeights(heightSamples(points), storage) !== null
  );
}
