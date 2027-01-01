import { useMemo } from "react";
import { loadRoutes, loadTowns, peekRoutes, peekTowns } from "@/routing/route-api";
import type {
  Route,
  RoutePoint,
  RoutingError,
  Town,
  TownsError,
  TownsSource,
} from "@/routing/types";
import { useLoaded } from "@/shared/use-loaded";
import { routePoints, type TripNight, type TripSettings } from "@/trip/address/trip-url";
import { planStops } from "@/trip/days/day-ends";
import {
  heightsAlreadyAsked,
  loadRouteHeights,
  peekRouteHeights,
} from "@/trip/graph/route-heights";
import { townRadiusKm, tripSamples, viasOnRoute } from "@/trip/stops/stops";

const held = <T>(value: T | undefined) =>
  value === undefined ? undefined : { ok: true as const, value };

/** The routes found for the address's trip (`settings`) when `searchable`, the one chosen, the
 * towns along it, its road (its points, with their heights once those are in), and its stops,
 * planned by the hours driven each day (`drive`), each of the `nights` ending a day. Heights are
 * asked only when `askHeights`, and used whenever they are already at hand. */
export function useRouteStops(
  settings: TripSettings,
  drive: number[],
  nights: TripNight[],
  { askHeights, searchable }: { askHeights: boolean; searchable: boolean },
) {
  const { from, vias, to, spacing } = settings;
  const points = routePoints(settings);
  const routesKey =
    points && searchable ? JSON.stringify(points.map((p) => [p.latitude, p.longitude])) : null;
  const routes = useLoaded<Route[], RoutingError>(
    routesKey,
    async () => {
      const result = await loadRoutes(points ?? []);
      return result.ok ? { ok: true, value: result.routes } : result;
    },
    { peek: () => held(peekRoutes(points ?? [])) },
  );
  const found = routes.status === "done" ? routes.value : [];
  const selected = Math.min(settings.route, Math.max(0, found.length - 1));
  const route = found[selected] ?? null;

  // Depends on askHeights so unticking checks again, keeping heights asked since the tick.
  const heightsWanted = useMemo(
    () => route !== null && (askHeights || heightsAlreadyAsked(route.points)),
    [route, askHeights],
  );
  // Only the chosen route's, as only its stops are shown.
  const heights = useLoaded<RoutePoint[], "unavailable">(
    route && heightsWanted ? `${routesKey}|${route.id}` : null,
    (signal) => loadRouteHeights(route?.points ?? [], signal),
    { peek: () => held(route ? peekRouteHeights(route.points) : undefined) },
  );
  const road = heights.status === "done" ? heights.value : (route?.points ?? null);

  const samples = useMemo(() => (road ? tripSamples(road, spacing) : []), [road, spacing]);
  const radiusKm = townRadiusKm(spacing);
  const townsKey = route ? `${routesKey}|${route.id}|${spacing}` : null;
  const towns = useLoaded<{ candidates: Town[][]; source: TownsSource }, TownsError>(
    townsKey,
    async () => {
      const result = await loadTowns(samples.slice(1, -1), radiusKm);
      return result.ok ? { ok: true, value: result } : result;
    },
    { peek: () => held(peekTowns(samples.slice(1, -1), radiusKm)) },
  );

  // Without town names the trip is still listed, by km along the way.
  const named = towns.status === "done" ? towns.value.candidates : null;
  const unnamed = towns.status === "failed";
  const candidates = useMemo(() => named ?? (unnamed ? [] : null), [named, unnamed]);
  // From the road rather than the route, so a stop on the way gets its height too.
  const viaPlaces = useMemo(
    () => (route && road ? viasOnRoute({ points: road, vias: route.vias }, vias) : []),
    [route, road, vias],
  );
  const placed = useMemo(() => {
    if (!route || !road || !from || !to || !candidates) return null;
    return planStops(road, samples, candidates, {
      from,
      to,
      vias: viaPlaces,
      countries: route.countries,
      ferries: route.ferries,
      spacingKm: spacing,
      drive,
      nights,
    });
  }, [route, road, from, viaPlaces, to, candidates, samples, spacing, drive, nights]);

  return { routes, found, selected, route, towns, heights, road, viaPlaces, placed };
}
