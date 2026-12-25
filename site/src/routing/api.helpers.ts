import type { LatLon, RoutingError, TownsAnswer, TownsError, TownsResult } from "@/routing/types";
import { HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";

// What the app's own /api/routes and /api/towns accept and answer: the handlers check requests
// against these limits, and the browser keeps its town samples within them.

/** Start, up to 48 places to pass, and end: no real trip comes near it, and it bounds the address
 * and what one search may cost. */
export const MAX_ROUTE_POINTS = 50;
export const ROUTE_ALTERNATIVES = 3;
/** A 6,250 km route at 25 km spacing, sampled every 6.25 km; the browser spaces longer routes'
 * samples wider. */
export const MAX_TOWN_SAMPLES = 1000;
export const MAX_TOWN_RADIUS_KM = 25;
/** The best towns answered per sample: more than one, so a bigger town just past a smaller one
 * still reaches the browser, which picks among them. The nearest is added when not among them,
 * so an answer holds up to 4,000 towns for `MAX_TOWN_SAMPLES`, about half a megabyte (plus one
 * per sample in `towns`, for pages from before `candidates`). */
export const TOWNS_PER_SAMPLE = 3;
/** The routing provider's credits one client's searches may spend per window: 20 searches between
 * two places (2 credits each, as they ask for alternatives), or fewer through many places. */
export const ROUTE_CREDIT_LIMIT = { credits: 40, windowMs: HOUR_MS };
/** Town lookups one client may make per window: a trip asks once per route and spacing, and an
 * Overpass place finder would otherwise relay anyone's queries under this site's fair use. */
export const TOWNS_LOOKUP_LIMIT = { lookups: 120, windowMs: HOUR_MS };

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

/** A place finder's result as /api/towns answers it, with `towns` beside `candidates` for pages
 * still running the script from before them. */
export function townsAnswer(result: TownsResult): TownsAnswer {
  if (!result.ok) return result;
  return { ...result, towns: result.candidates.map((towns) => towns[0] ?? null) };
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
