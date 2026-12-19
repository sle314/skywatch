import type { LatLon, RoutingError, TownsError } from "@/routing/types";
import { isRecord } from "@/shared/json";

// What the app's own /api/routes and /api/towns accept and answer: the handlers check requests
// against these limits, and the browser keeps its town samples within them.

/** Start, at most one stop between, and end. */
export const MAX_ROUTE_POINTS = 3;
export const ROUTE_ALTERNATIVES = 3;
/** A 25,000 km route sampled every 25 km; the browser spaces longer routes' samples wider. */
export const MAX_TOWN_SAMPLES = 1000;
export const MAX_TOWN_RADIUS_KM = 25;
/** Route searches one client may make per window, as each spends the routing provider's credits. */
export const ROUTE_SEARCH_LIMIT = { searches: 10, windowMs: 60 * 60 * 1000 };
/** Route searches all clients together may make per UTC day on one server instance, about 200
 * of GraphHopper's free 500 credits. Each instance counts from zero when it starts, so this
 * limits a burst, not the day's credits. */
export const ROUTE_SEARCH_DAILY_BUDGET = 100;
/** Town lookups one client may make per window: a trip asks once per route and spacing, and an
 * Overpass place finder would otherwise relay anyone's queries under this site's fair use. */
export const TOWNS_LOOKUP_LIMIT = { lookups: 120, windowMs: 60 * 60 * 1000 };

function latLon(value: unknown): LatLon | null {
  if (!isRecord(value)) return null;
  const { latitude, longitude } = value;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function latLons(value: unknown, min: number, max: number): LatLon[] | null {
  if (!Array.isArray(value) || value.length < min || value.length > max) return null;
  const points = value.map(latLon);
  return points.every((point) => point !== null) ? points : null;
}

/** The points of a /api/routes request, or null when it is malformed. */
export function routesRequest(body: unknown): { points: LatLon[] } | null {
  const points = isRecord(body) ? latLons(body.points, 2, MAX_ROUTE_POINTS) : null;
  return points ? { points } : null;
}

/** The samples and radius of a /api/towns request, or null when it is malformed. */
export function townsRequest(body: unknown): { samples: LatLon[]; radiusKm: number } | null {
  if (!isRecord(body)) return null;
  const samples = latLons(body.samples, 0, MAX_TOWN_SAMPLES);
  const { radiusKm } = body;
  if (!samples || typeof radiusKm !== "number") return null;
  if (!(radiusKm > 0 && radiusKm <= MAX_TOWN_RADIUS_KM)) return null;
  return { samples, radiusKm };
}

export const ERROR_STATUS: Record<RoutingError | TownsError, number> = {
  badInput: 400,
  notConfigured: 503,
  quotaExceeded: 429,
  tooMany: 429,
  unavailable: 502,
};

/** Whether a request comes from another site's page; requests from tools without the header
 * pass, as a browser always sends it. */
export function crossSite(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

/** The client's address. Vercel sets both headers from the connection, overwriting what a
 * client sends; on a host without such a proxy a client can fake them and dodge the limit. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return real || forwarded || "unknown";
}

/** Allows each client `limit` requests per fixed window, kept in memory: each server instance
 * counts on its own. At most `maxClients` are remembered, the oldest forgotten first. */
export function rateLimiter({
  limit,
  windowMs,
  maxClients = 10_000,
}: {
  limit: number;
  windowMs: number;
  maxClients?: number;
}) {
  const windows = new Map<string, { start: number; count: number }>();
  const expired = (start: number, now: number) => now - start >= windowMs;

  function makeRoom(now: number) {
    for (const [client, window] of windows) {
      if (expired(window.start, now)) windows.delete(client);
    }
    // Map keeps insertion order, and a client's new window is inserted afresh.
    const oldest = windows.keys().next();
    if (windows.size >= maxClients && !oldest.done) windows.delete(oldest.value);
  }

  return {
    /** Counts a request from `client`, saying whether it is within the limit. */
    allow(client: string, now: number): boolean {
      let window = windows.get(client);
      if (!window || expired(window.start, now)) {
        windows.delete(client);
        if (windows.size >= maxClients) makeRoom(now);
        window = { start: now, count: 0 };
        windows.set(client, window);
      }
      window.count += 1;
      return window.count <= limit;
    },
    /** How many clients are remembered. */
    get size() {
      return windows.size;
    },
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Allows `limit` requests per UTC day across all clients, kept in memory per server instance. */
export function dailyBudget(limit: number) {
  let day = -1;
  let count = 0;
  return {
    /** Counts a request, saying whether the day's budget still covers it. */
    allow(now: number): boolean {
      const today = Math.floor(now / DAY_MS);
      if (today !== day) {
        day = today;
        count = 0;
      }
      if (count >= limit) return false;
      count += 1;
      return true;
    },
    /** Hands back a request counted at `now` that turned out to cost nothing. */
    giveBack(now: number) {
      if (Math.floor(now / DAY_MS) === day) count = Math.max(0, count - 1);
    },
  };
}
