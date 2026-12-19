import { type Fetched, fetchForecast } from "@/weather/open-meteo";
import { forecastUrl } from "@/weather/open-meteo.helpers";
import type { City, DayForecast } from "@/weather/types";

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
