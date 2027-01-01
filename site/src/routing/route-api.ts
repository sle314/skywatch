import { isRoutingAnswer, isTownsAnswer } from "@/routing/api.helpers";
import type { LatLon, Route, RoutingResult, TownsResult } from "@/routing/types";
import { errorMessage } from "@/shared/error-message";
import { fetchJson } from "@/shared/fetch-json";

// The browser's client for the app's own /api/routes and /api/towns. Answers are kept for the
// session, so going back to a route or spacing already seen asks no service again; failures are
// forgotten so a retry asks.

// Longer than the server's slowest answer: Overpass's two tries and the wait between them.
const TIMEOUT_MS = 100_000;

const routesCache = new Map<string, Promise<RoutingResult>>();
const townsCache = new Map<string, Promise<TownsResult>>();

// What the host's firewall means by its own 429 page, which isn't the app's answer.
const TOO_MANY = { ok: false, error: "tooMany" } as const;

async function post<T extends { ok: boolean }>(
  path: string,
  body: object,
  { isAnswer, failed, limited }: { isAnswer: (json: unknown) => json is T; failed: T; limited: T },
): Promise<T> {
  const fetched = await fetchJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: TIMEOUT_MS,
  });
  if (!fetched.ok && fetched.failed === "network") {
    console.warn("api_request_failed", { path, error: errorMessage(fetched.error) });
    return failed;
  }
  // The app answers its own refusals as JSON too, under an error status.
  const json = fetched.ok
    ? fetched.json
    : fetched.failed === "status"
      ? await fetched.response.json().catch(() => null)
      : null;
  if (isAnswer(json)) return json;
  if (fetched.status === 429) return limited;
  console.warn("api_answer_malformed", { path, status: fetched.status });
  return failed;
}

function cached<T extends { ok: boolean }>(
  cache: Map<string, Promise<T>>,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const hit = cache.get(key);
  if (hit) return hit;
  const result = load().then((answer) => {
    if (!answer.ok) cache.delete(key);
    return answer;
  });
  cache.set(key, result);
  return result;
}

// Cities and route points carry names and distances the services needn't see.
const bareLatLon = ({ latitude, longitude }: LatLon) => ({ latitude, longitude });

const routesBody = (points: LatLon[]) => ({ points: points.map(bareLatLon) });

// The searches answered with routes, by request; the cache also holds those still on their way.
const routesFound = new Map<string, Route[]>();
const townsFound = new Map<string, TownsResult & { ok: true }>();

export function loadRoutes(points: LatLon[]): Promise<RoutingResult> {
  const body = routesBody(points);
  const key = JSON.stringify(body);
  return cached(routesCache, key, async () => {
    const result = await post("/api/routes", body, {
      isAnswer: isRoutingAnswer,
      failed: { ok: false, error: "unavailable" },
      limited: TOO_MANY,
    });
    if (!result.ok) return result;
    const routes = result.routes.map(normalised);
    routesFound.set(key, routes);
    return { ok: true, routes };
  });
}

/** A route as a server from before this page's may answer it: without ferries (then read as
 * none), or with its one stop on the way as `via`. */
type AnsweredRoute = Route & { via?: { km: number; seconds: number } };

const normalised = ({ via, ...route }: AnsweredRoute): Route => ({
  ...route,
  ferries: Array.isArray(route.ferries) ? route.ferries : [],
  ...(via && !route.vias ? { vias: [via] } : {}),
});

/** Whether this page holds routes found through `points`, so showing them asks the service
 * nothing. Not while a search is on its way: it may yet fail, and showing it would search again. */
export function holdsRoutes(points: LatLon[]): boolean {
  return routesFound.has(JSON.stringify(routesBody(points)));
}

/** Whether this page holds the routes for a trip's places; false until it names both ends. */
export function routesHeld(places: { from: LatLon | null; vias: LatLon[]; to: LatLon | null }) {
  const { from, vias, to } = places;
  return from !== null && to !== null && holdsRoutes([from, ...vias, to]);
}

/** The routes this page found through `points`, the same array each time, or undefined. */
export const peekRoutes = (points: LatLon[]) => routesFound.get(JSON.stringify(routesBody(points)));

const townsBody = (samples: LatLon[], radiusKm: number) => ({
  samples: samples.map(bareLatLon),
  radiusKm,
});

export function loadTowns(samples: LatLon[], radiusKm: number): Promise<TownsResult> {
  const body = townsBody(samples, radiusKm);
  const key = JSON.stringify(body);
  return cached(townsCache, key, async () => {
    const result = await post("/api/towns", body, {
      isAnswer: isTownsAnswer,
      failed: { ok: false, error: "unavailable" },
      limited: TOO_MANY,
    });
    if (result.ok) townsFound.set(key, result);
    return result;
  });
}

/** The towns this page found for `samples`, the same answer each time, or undefined. */
export const peekTowns = (samples: LatLon[], radiusKm: number) =>
  townsFound.get(JSON.stringify(townsBody(samples, radiusKm)));
