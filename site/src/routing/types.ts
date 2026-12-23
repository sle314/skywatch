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
  /** Metres above sea level, once the route's heights are in (asked from Open-Meteo in the
   * browser, never from the routing provider). */
  altitude?: number;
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

/** The route crosses by ferry from where it boards (`fromKm`) to where it lands (`toKm`). */
export interface RouteFerry {
  fromKm: number;
  toKm: number;
}

export interface Route {
  id: string;
  distanceKm: number;
  durationSeconds: number;
  /** Roughly one point per km, start and end included. */
  points: RoutePoint[];
  /** Where the route reaches each of its stops on the way, in order, when the provider says. */
  vias?: { km: number; seconds: number }[];
  /** In the order the route first takes them. */
  roads: RouteRoad[];
  /** In the order the route crosses them. */
  countries: RouteCountry[];
  /** In route order. */
  ferries: RouteFerry[];
}

/** `quotaExceeded` is the routing provider's own limit, `tooMany` this site's limit per client. */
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
  /** How many people live there, when the data says. */
  population?: number;
  /** The country it is in, ISO 3166-1 alpha-2, when the data says. */
  countryCode?: string;
}

export type TownsError = "badInput" | "tooMany" | "unavailable";

/** Whose data named the towns, as their licences ask for credit where the names are shown. */
export type TownsSource = "geonames" | "openstreetmap";

/** One entry per sample asked about: the best `TOWNS_PER_SAMPLE` towns within the radius, best
 * first, and the nearest if not among them, or none. */
export type TownsResult =
  | { ok: true; candidates: Town[][]; source: TownsSource }
  | { ok: false; error: TownsError };

/** What /api/towns answers: also each sample's best town alone, for pages still running the
 * script from before `candidates`. */
export type TownsAnswer =
  | { ok: true; candidates: Town[][]; towns: (Town | null)[]; source: TownsSource }
  | { ok: false; error: TownsError };
