// The app's own shapes for routes and towns. Every routing or place provider is translated into
// these, so nothing outside a provider's adapter knows which service answered.

export interface LatLon {
  latitude: number;
  longitude: number;
}

/** A point along a route, with how far and how long it is from the start. */
export interface RoutePoint extends LatLon {
  km: number;
  seconds: number;
}

/** A road the route follows, by its number (e.g. "A4"), with how many km of it. */
export interface RouteRoad {
  name: string;
  km: number;
}

/** The route enters this country (ISO 3166-1 alpha-2, e.g. "HR") at this km. */
export interface RouteCountry {
  code: string;
  fromKm: number;
}

export interface Route {
  id: string;
  distanceKm: number;
  durationSeconds: number;
  /** Roughly one point per km, start and end included. */
  points: RoutePoint[];
  /** Where the route reaches its stop on the way, when there is one and the provider says. */
  via?: { km: number; seconds: number };
  /** In the order the route first takes them. */
  roads: RouteRoad[];
  /** In the order the route crosses them. */
  countries: RouteCountry[];
}

/** `quotaExceeded` is the routing provider's own limit or this site's daily budget, `tooMany` this
 * site's limit per client. */
export type RoutingError =
  | "notConfigured"
  | "badInput"
  | "quotaExceeded"
  | "tooMany"
  | "unavailable";

export type RoutingResult = { ok: true; routes: Route[] } | { ok: false; error: RoutingError };

export interface Town extends LatLon {
  id: string;
  name: string;
  kind: "city" | "town";
}

export type TownsError = "badInput" | "tooMany" | "unavailable";

/** Whose data named the towns, as their licences ask for credit where the names are shown. */
export type TownsSource = "geonames" | "openstreetmap";

/** One entry per sample asked about: its nearest town, or null when none is near enough. */
export type TownsResult =
  | { ok: true; towns: (Town | null)[]; source: TownsSource }
  | { ok: false; error: TownsError };
