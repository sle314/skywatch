import type { RoutePoint } from "@/routing/types";
import type { Outcome } from "@/shared/loaded.helpers";
import { heightSamples, withHeights } from "@/trip/graph/route-heights.helpers";
import { fetchElevations } from "@/weather/open-meteo";

// Kept for the session, so going back to a route already shown asks no heights again; a failure,
// or an answer missing some heights, is not kept, so a retry asks.
const known = new WeakMap<RoutePoint[], RoutePoint[]>();

/** The route's `points` with their altitudes, from Open-Meteo's heights at `heightSamples`. */
export async function loadRouteHeights(
  points: RoutePoint[],
  signal?: AbortSignal,
): Promise<Outcome<RoutePoint[], "unavailable">> {
  const kept = known.get(points);
  if (kept) return { ok: true, value: kept };
  const samples = heightSamples(points);
  const fetched = await fetchElevations(samples, signal);
  if (!fetched.ok) return { ok: false, error: "unavailable" };
  const value = withHeights(points, samples, fetched.value);
  if (!fetched.value.includes(null)) known.set(points, value);
  return { ok: true, value };
}
