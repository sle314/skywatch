import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import { haversineKm, nearestPoint, pointAtKm, sampleRoute } from "@/routing/geometry";
import type { Route, RouteCountry, RoutePoint, Town } from "@/routing/types";
import { nearestHour, type Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

/** A place along the trip that gets a forecast. */
export interface Stop {
  id: string;
  /** "start", "via" and "end" are the trip's own places, "town" the nearest one to a point on the
   * way, "mark" a point with no town near, named by its km. */
  kind: "start" | "via" | "end" | "town" | "mark";
  name: string;
  /** The country the route is in there, ISO 3166-1 alpha-2 ("" unknown). */
  countryCode: string;
  latitude: number;
  longitude: number;
  /** Along the route from the start. */
  km: number;
  /** Driving time from the start. */
  seconds: number;
}

/** How far from a sample point a town may be. */
export function townRadiusKm(spacingKm: number): number {
  return Math.min(spacingKm / 2, 15);
}

/** The route's points every `spacingKm`, spaced wider when a route is so long that the points
 * between its ends would be more than the town lookup takes. */
export function tripSamples(points: RoutePoint[], spacingKm: number): RoutePoint[] {
  const lengthKm = (points.at(-1)?.km ?? 0) - (points[0]?.km ?? 0);
  return sampleRoute(points, Math.max(spacingKm, lengthKm / (MAX_TOWN_SAMPLES + 1)));
}

/** The country the route is in `km` from the start. */
export function countryAt(countries: RouteCountry[], km: number): string {
  return countries.findLast((country) => country.fromKm <= km)?.code ?? countries[0]?.code ?? "";
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** How far along the route either side of the stop on the way its shape is judged. */
const TURN_WINDOW_KM = 10;
/** Closer than this, the route's points either side of the stop on the way mean it turned back:
 * a route passing straight through has them about twice the window apart. Judged by shape, not
 * heading, so a loop or roundabout at the turnaround still counts. */
const TURNED_BACK_KM = 10;

/** Where the route meets its stop on the way, and whether it turns back there. */
export interface ViaOnRoute {
  city: City;
  at: RoutePoint;
  turnsBack: boolean;
}

/** The stop on the way on `route`: where the provider says the route reaches it, else the
 * route's point nearest it. */
export function viaOnRoute(route: Pick<Route, "points" | "via">, city: City): ViaOnRoute | null {
  const reached = route.via ? pointAtKm(route.points, route.via.km) : null;
  const at =
    reached && route.via
      ? { ...reached, seconds: route.via.seconds }
      : nearestPoint(route.points, city);
  if (!at) return null;
  // Clamped to the route's ends.
  const before = pointAtKm(route.points, at.km - TURN_WINDOW_KM);
  const after = pointAtKm(route.points, at.km + TURN_WINDOW_KM);
  const turnsBack =
    before !== null && after !== null && haversineKm(before, after) < TURNED_BACK_KM;
  return { city, at, turnsBack };
}

/**
 * The trip's stops: its start, the town nearest each sample between (`towns[i]` belongs to
 * `samples[i + 1]`), its stop on the way, and its end. Each leg lists a town once, at the first
 * samples it wins (the closest of those in a row): a big town can win samples on both sides of a
 * smaller one, and a ring road keeps winning its city. Only when the route turns back at the stop
 * on the way, the one turnaround the trip knows of, may the way back list a town again. A town
 * named like one of the trip's own places within a spacing of it as the crow flies is left out,
 * as that place stands for it.
 */
export function buildStops(
  samples: RoutePoint[],
  towns: (Town | null)[],
  trip: {
    from: City;
    to: City;
    via?: ViaOnRoute | null;
    countries: RouteCountry[];
  },
): Stop[] {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) return [];
  const place = (city: City, point: RoutePoint, kind: "start" | "via" | "end"): Stop => ({
    id: kind,
    kind,
    name: city.name,
    countryCode: countryAt(trip.countries, point.km),
    latitude: city.latitude,
    longitude: city.longitude,
    km: point.km,
    seconds: point.seconds,
  });
  // Samples are evenly spaced but for the last.
  const spacingKm = (samples[1]?.km ?? last.km) - first.km;
  // As the crow flies, so a namesake on a winding approach still counts as near.
  const own = [trip.from, trip.to, ...(trip.via ? [trip.via.city] : [])];
  const standsFor = (town: Town) =>
    own.some((city) => sameName(town.name, city.name) && haversineKm(town, city) <= spacingKm);
  const via = trip.via;

  const between: { stop: Stop; distance: number }[] = [];
  let listed = new Set<string>();
  let backLeg = false;
  samples.slice(1, -1).forEach((sample, index) => {
    const town = towns[index] ?? null;
    if (town && standsFor(town)) return;
    if (via?.turnsBack && !backLeg && sample.km >= via.at.km) {
      backLeg = true;
      listed = new Set();
    }
    const stop: Stop = {
      id: town ? town.id : `km-${Math.round(sample.km)}`,
      kind: town ? "town" : "mark",
      name: town ? town.name : "",
      countryCode: countryAt(trip.countries, sample.km),
      latitude: town ? town.latitude : sample.latitude,
      longitude: town ? town.longitude : sample.longitude,
      km: sample.km,
      seconds: sample.seconds,
    };
    const distance = town ? haversineKm(sample, town) : 0;
    if (!listed.has(stop.id)) {
      listed.add(stop.id);
      between.push({ stop, distance });
      return;
    }
    // Still the same run of samples: keep the one passing closest.
    const previous = between.at(-1);
    if (previous?.stop.id === stop.id && distance < previous.distance) {
      between[between.length - 1] = { stop, distance };
    }
  });

  const stops = [place(trip.from, first, "start"), ...between.map(({ stop }) => stop)];
  if (trip.via) {
    const via = place(trip.via.city, trip.via.at, "via");
    const after = stops.findIndex((stop) => stop.km > via.km);
    stops.splice(after === -1 ? stops.length : after, 0, via);
  }
  stops.push(place(trip.to, last, "end"));
  return stops;
}

/** From the departure to the arrival at the last stop. */
export function tripSpan(stops: Stop[], departure: number): Span {
  return { from: departure, to: departure + (stops.at(-1)?.seconds ?? 0) * 1000 };
}

export type WeatherAt =
  | { status: "found"; weather: TimedWeather }
  | { status: "past" }
  | { status: "beyond" };

/** The forecast hour nearest an instant, from the hours asked over `days`: before them is
 * "past", after them or missing "beyond" (the forecast reaches 16 days ahead). */
export function weatherAt(hours: TimedWeather[], instant: number, days: Span): WeatherAt {
  const hour = nearestHour(instant);
  if (hour < days.from) return { status: "past" };
  const weather = hours.find((entry) => entry.time === hour);
  return weather ? { status: "found", weather } : { status: "beyond" };
}

const arrivesWithin = (stop: Stop, departure: number, days: Span) => {
  const hour = nearestHour(departure + stop.seconds * 1000);
  return hour >= days.from && hour <= days.to;
};

/** The stops worth a forecast: those the car reaches within the days asked about. */
export function stopsWithin(stops: Stop[], departure: number, days: Span): Stop[] {
  return stops.filter((stop) => arrivesWithin(stop, departure, days));
}

/** Every stop's hours, from those fetched for `stopsWithin` in its order; none for the rest. */
export function hoursByStop(
  stops: Stop[],
  departure: number,
  days: Span,
  fetched: TimedWeather[][],
): TimedWeather[][] {
  let next = 0;
  return stops.map((stop) => {
    if (!arrivesWithin(stop, departure, days)) return [];
    const hours = fetched[next] ?? [];
    next += 1;
    return hours;
  });
}
