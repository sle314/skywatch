import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import { haversineKm, sampleRoute } from "@/routing/geometry";
import type { RouteCountry, RoutePoint, Town } from "@/routing/types";
import { nearestHour, type Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

/** A place along the trip that gets a forecast. */
export interface Stop {
  id: string;
  /** "start" and "end" are the trip's own places, "town" the nearest one to a point on the way,
   * "mark" a point with no town near, named by its km. */
  kind: "start" | "end" | "town" | "mark";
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

/**
 * The trip's stops: its start, the town nearest each sample between (`towns[i]` belongs to
 * `samples[i + 1]`), and its end. A town that is nearest to several samples in a row is kept
 * once, at the sample that passes closest; a town named like the start or end is left out.
 */
export function buildStops(
  samples: RoutePoint[],
  towns: (Town | null)[],
  trip: { from: City; to: City; countries: RouteCountry[] },
): Stop[] {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) return [];
  const place = (city: City, point: RoutePoint, kind: "start" | "end"): Stop => ({
    id: kind,
    kind,
    name: city.name,
    countryCode: countryAt(trip.countries, point.km),
    latitude: city.latitude,
    longitude: city.longitude,
    km: point.km,
    seconds: point.seconds,
  });

  const between: { stop: Stop; distance: number }[] = [];
  samples.slice(1, -1).forEach((sample, index) => {
    const town = towns[index] ?? null;
    if (town && (sameName(town.name, trip.from.name) || sameName(town.name, trip.to.name))) return;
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
    const previous = between.at(-1);
    if (previous?.stop.id === stop.id) {
      if (distance < previous.distance) between[between.length - 1] = { stop, distance };
    } else if (!between.some((entry) => entry.stop.id === stop.id)) {
      // A big town can win samples on both sides of a smaller one; it is listed once, first.
      between.push({ stop, distance });
    }
  });

  return [
    place(trip.from, first, "start"),
    ...between.map(({ stop }) => stop),
    place(trip.to, last, "end"),
  ];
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
