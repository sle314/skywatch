import "server-only";
import { geoNames } from "@/routing/providers/geonames";
import { graphHopper } from "@/routing/providers/graphhopper";
import { overpass } from "@/routing/providers/overpass";
import type { LatLon, RoutingResult, TownsResult } from "@/routing/types";

/** Plans driving routes. An adapter turns one service's answer into the app's own `Route`s and
 * keeps that service's limits to itself. */
export interface RoutingProvider {
  /** `points` are the start, any stops between, and the end; `alternatives` is the most routes
   * wanted, which a provider may not reach; `signal` calls the search off (the visitor left);
   * `canSpend` is asked before the search spends `extra` credits beyond its price, and a search
   * it refuses answers `tooMany`. */
  findRoutes(request: {
    points: LatLon[];
    alternatives: number;
    signal?: AbortSignal;
    canSpend?: (extra: number) => Promise<boolean>;
  }): Promise<RoutingSearch>;
  /** The credits one search through `pointCount` points costs, so the route handler can charge
   * a client for it without knowing the provider's limits. */
  credits(pointCount: number): number;
}

/** A search's answer, and the credits its requests cost, refused ones included. */
export interface RoutingSearch {
  result: RoutingResult;
  spent: number;
}

/** Finds the cities and towns within `radiusKm` of each sample point, the best
 * `TOWNS_PER_SAMPLE` first and the nearest (`townsNear`), so the browser can choose among them. */
export interface PlaceFinder {
  nearestTowns(samples: LatLon[], radiusKm: number): Promise<TownsResult>;
}

export type Env = Record<string, string | undefined>;

// To add a provider: write its adapter in providers/, then name it here.
export const ROUTING_PROVIDERS: Record<string, (env: Env) => RoutingProvider> = {
  graphhopper: graphHopper,
};

export const PLACE_FINDERS: Record<string, (env: Env) => PlaceFinder> = {
  geonames: geoNames,
  overpass,
};

/** The entry `name` registers, never one inherited from `Object.prototype` ("constructor"). */
function registered<T>(registry: Record<string, T>, name: string): T | undefined {
  return Object.hasOwn(registry, name) ? registry[name] : undefined;
}

const notConfigured: RoutingProvider = {
  findRoutes: async () => ({ result: { ok: false, error: "notConfigured" }, spent: 0 }),
  credits: () => 0,
};

/** The routing provider `ROUTING_PROVIDER` names, GraphHopper when it is unset. */
export function routingProvider(env: Env = process.env): RoutingProvider {
  const name = env.ROUTING_PROVIDER?.trim() || "graphhopper";
  const create = registered(ROUTING_PROVIDERS, name);
  if (create) return create(env);
  console.error("routing_provider_unknown", { name });
  return notConfigured;
}

/** The place finder `PLACE_FINDER` names, the bundled GeoNames list when it is unset or unknown. */
export function placeFinder(env: Env = process.env): PlaceFinder {
  const name = env.PLACE_FINDER?.trim() || "geonames";
  const create = registered(PLACE_FINDERS, name);
  if (create) return create(env);
  console.error("place_finder_unknown", { name });
  return geoNames(env);
}
