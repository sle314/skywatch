import type { LatLon, Route, RoutingResult, TownsResult } from "@/routing/types";
import { errorMessage } from "@/shared/error-message";
import { fetchJson } from "@/shared/fetch-json";
import { isRecord } from "@/shared/json";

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
  failed: T,
  limited: T,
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
  if (isRecord(json) && "ok" in json) return json as T;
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

// The searches answered with routes; the cache also holds those still on their way.
const routesFound = new Set<string>();

export function loadRoutes(points: LatLon[]): Promise<RoutingResult> {
  const body = routesBody(points);
  const key = JSON.stringify(body);
  return cached(routesCache, key, async () => {
    const result = await post<RoutingResult>(
      "/api/routes",
      body,
      { ok: false, error: "unavailable" },
      TOO_MANY,
    );
    if (!result.ok) return result;
    routesFound.add(key);
    return { ok: true, routes: result.routes.map(normalised) };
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

export function loadTowns(samples: LatLon[], radiusKm: number): Promise<TownsResult> {
  const body = { samples: samples.map(bareLatLon), radiusKm };
  return cached(townsCache, JSON.stringify(body), async () => {
    const result = await post<TownsResult>(
      "/api/towns",
      body,
      { ok: false, error: "unavailable" },
      TOO_MANY,
    );
    if (!result.ok || Array.isArray(result.candidates)) return result;
    console.warn("api_answer_malformed", { path: "/api/towns" });
    return { ok: false, error: "unavailable" };
  });
}
