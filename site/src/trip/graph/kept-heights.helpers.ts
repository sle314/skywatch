import type { RoutePoint } from "@/routing/types";
import { fnv1a } from "@/shared/fnv1a";
import { isRecord } from "@/shared/json";
import { placeKey } from "@/weather/open-meteo.helpers";

/** How many routes' heights the browser keeps: about 1.2 KB a route of `MAX_HEIGHT_SAMPLES`, so
 * about 180 KB at most beside the lists kept in the same storage. */
export const KEPT_HEIGHT_ROUTES = 150;

/** One route's heights: `h` its samples' heights to the metre, `u` when last used. */
export interface KeptRoute {
  h: number[];
  u: number;
}

/** Every route's kept heights; `v` changes with the record's meaning, so an old one is dropped. */
export interface KeptHeights {
  v: 1;
  routes: Record<string, KeptRoute>;
}

/** Names a route by its height samples: the same route from the routing service gives the same
 * samples, and so the same key, across reloads; the count makes two routes sharing a hash
 * unlikely. */
export const heightsKey = (samples: RoutePoint[]): string =>
  `${fnv1a(samples.map(placeKey).join(";"))}-${samples.length}`;

const isKeptRoute = (value: unknown): value is KeptRoute =>
  isRecord(value) &&
  Number.isFinite(value.u) &&
  Array.isArray(value.h) &&
  value.h.every(Number.isFinite);

export const isKeptHeights = (value: unknown): value is KeptHeights =>
  isRecord(value) &&
  value.v === 1 &&
  isRecord(value.routes) &&
  Object.values(value.routes).every(isKeptRoute);

/** The route kept under `key` with a height for each of its `count` samples, or null: a record
 * edited or broken by hand may hold fewer. */
export function keptRoute(
  record: KeptHeights | null,
  key: string,
  count: number,
): KeptRoute | null {
  const route = record?.routes[key];
  return route && route.h.length === count ? route : null;
}

/** `record` with `heights` kept under `key` as used `now`, dropping the least recently used past
 * `KEPT_HEIGHT_ROUTES`. */
export function withKept(
  record: KeptHeights | null,
  key: string,
  heights: number[],
  now: number,
): KeptHeights {
  const routes = Object.entries({
    ...record?.routes,
    [key]: { h: heights.map(Math.round), u: now },
  });
  const kept = routes.sort(([, a], [, b]) => b.u - a.u).slice(0, KEPT_HEIGHT_ROUTES);
  return { v: 1, routes: Object.fromEntries(kept) };
}
