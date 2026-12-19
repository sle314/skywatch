import type { LatLon, RoutingError, TownsError } from "@/routing/types";

// What the app's own /api/routes and /api/towns accept and answer, shared by the handlers and
// the browser's client for them.

/** Start, at most one stop between, and end. */
export const MAX_ROUTE_POINTS = 3;
export const ROUTE_ALTERNATIVES = 3;
/** A 5,000 km route sampled every 25 km. */
export const MAX_TOWN_SAMPLES = 200;
export const MAX_TOWN_RADIUS_KM = 25;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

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
  unavailable: 502,
};

/** Whether a request comes from another site's page; requests from tools without the header
 * pass, as a browser always sends it. */
export function crossSite(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}
