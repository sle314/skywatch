import { useMemo } from "react";
import { loadRoutes, loadTowns } from "@/routing/route-api";
import type { Route, RoutingError, Town, TownsError, TownsSource } from "@/routing/types";
import { useLoaded } from "@/shared/use-loaded";
import { planStops } from "@/trip/day-ends";
import { townRadiusKm, tripSamples, viaOnRoute } from "@/trip/stops";
import { routePoints, type TripNight, type TripSettings } from "@/trip/trip-url";

/** The routes found for the address's trip (`settings`), the one chosen, the towns along it and
 * its stops, planned by the hours driven each day (`drive`), each of the `nights` ending a day. */
export function useRouteStops(settings: TripSettings, drive: number[], nights: TripNight[]) {
  const { from, via, to, spacing } = settings;
  const points = routePoints(settings);
  const routesKey = points ? JSON.stringify(points.map((p) => [p.latitude, p.longitude])) : null;
  const routes = useLoaded<Route[], RoutingError>(routesKey, async () => {
    const result = await loadRoutes(points ?? []);
    return result.ok ? { ok: true, value: result.routes } : result;
  });
  const found = routes.status === "done" ? routes.value : [];
  const selected = Math.min(settings.route, Math.max(0, found.length - 1));
  const route = found[selected] ?? null;

  const samples = useMemo(
    () => (route ? tripSamples(route.points, spacing) : []),
    [route, spacing],
  );
  const radiusKm = townRadiusKm(spacing);
  const townsKey = route ? `${routesKey}|${route.id}|${spacing}` : null;
  const towns = useLoaded<{ candidates: Town[][]; source: TownsSource }, TownsError>(
    townsKey,
    async () => {
      const result = await loadTowns(samples.slice(1, -1), radiusKm);
      return result.ok ? { ok: true, value: result } : result;
    },
  );

  // Without town names the trip is still listed, by km along the way.
  const named = towns.status === "done" ? towns.value.candidates : null;
  const unnamed = towns.status === "failed";
  const candidates = useMemo(() => named ?? (unnamed ? [] : null), [named, unnamed]);
  const viaPlace = useMemo(() => (route && via ? viaOnRoute(route, via) : null), [route, via]);
  const placed = useMemo(() => {
    if (!route || !from || !to || !candidates) return null;
    return planStops(route.points, samples, candidates, {
      from,
      to,
      via: viaPlace,
      countries: route.countries,
      ferries: route.ferries,
      spacingKm: spacing,
      drive,
      nights,
    });
  }, [route, from, viaPlace, to, candidates, samples, spacing, drive, nights]);

  return { routes, found, selected, route, towns, viaPlace, placed };
}
