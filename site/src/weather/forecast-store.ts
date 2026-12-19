import { type Fetched, fetchForecast, fetchRouteForecast } from "@/weather/open-meteo";
import { forecastUrl, routeForecastUrl } from "@/weather/open-meteo.helpers";
import type { City, DayForecast, TimedWeather } from "@/weather/types";

/** How long a fetched forecast is reused; Open-Meteo updates its models about hourly. */
export const FRESH_MS = 10 * 60 * 1000;

type Entry = { at: number; forecast: Promise<Fetched<DayForecast[]>> };

// One request per place however many views show it; failures are forgotten so a retry fetches.
const cache = new Map<string, Entry>();

export function loadForecast(city: City, now = Date.now()): Promise<Fetched<DayForecast[]>> {
  const key = forecastUrl(city);
  const cached = cache.get(key);
  if (cached && now - cached.at < FRESH_MS) return cached.forecast;
  const forecast = fetchForecast(city).then((result) => {
    if (!result.ok) cache.delete(key);
    return result;
  });
  cache.set(key, { at: now, forecast });
  return forecast;
}

type RouteEntry = { at: number; forecast: Promise<Fetched<TimedWeather[][]>> };

const routeCache = new Map<string, RouteEntry>();

/** The hourly forecast at the places along a route, shared and refreshed like a city's. */
export function loadRouteForecast(
  places: Pick<City, "latitude" | "longitude">[],
  now = Date.now(),
): Promise<Fetched<TimedWeather[][]>> {
  const key = routeForecastUrl(places);
  const cached = routeCache.get(key);
  if (cached && now - cached.at < FRESH_MS) return cached.forecast;
  const forecast = fetchRouteForecast(places).then((result) => {
    if (!result.ok) routeCache.delete(key);
    return result;
  });
  routeCache.set(key, { at: now, forecast });
  return forecast;
}
