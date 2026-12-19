import { type Fetched, fetchForecast, fetchRouteForecast } from "@/weather/open-meteo";
import { forecastUrl, routeForecastKey, type Span } from "@/weather/open-meteo.helpers";
import type { City, DayForecast, TimedWeather } from "@/weather/types";

/** How long a fetched forecast is reused; Open-Meteo updates its models about hourly. */
export const FRESH_MS = 10 * 60 * 1000;

type Entry<T> = { at: number; forecast: Promise<Fetched<T>> };

// One request per place however many views show it; failures are forgotten so a retry fetches.
const cache = new Map<string, Entry<DayForecast[]>>();
const routeCache = new Map<string, Entry<TimedWeather[][]>>();

function whileFresh<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  now: number,
  fetch: () => Promise<Fetched<T>>,
): Promise<Fetched<T>> {
  const cached = entries.get(key);
  if (cached && now - cached.at < FRESH_MS) return cached.forecast;
  const forecast = fetch().then((result) => {
    if (!result.ok) entries.delete(key);
    return result;
  });
  entries.set(key, { at: now, forecast });
  return forecast;
}

export function loadForecast(
  city: Pick<City, "latitude" | "longitude">,
  now = Date.now(),
): Promise<Fetched<DayForecast[]>> {
  return whileFresh(cache, forecastUrl(city), now, () => fetchForecast(city));
}

/** The hourly forecast at the places along a route, shared and refreshed like a city's. */
export function loadRouteForecast(
  places: Pick<City, "latitude" | "longitude">[],
  days: Span,
  now = Date.now(),
): Promise<Fetched<TimedWeather[][]>> {
  return whileFresh(routeCache, routeForecastKey(places, days), now, () =>
    fetchRouteForecast(places, days),
  );
}
