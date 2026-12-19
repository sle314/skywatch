import {
  forecastUrl,
  MIN_SEARCH_LENGTH,
  parseCitySearch,
  parseForecast,
  parseRouteForecast,
  routeForecastUrl,
  type Span,
  searchUrl,
} from "@/weather/open-meteo.helpers";
import type { City, DayForecast, TimedWeather } from "@/weather/types";

// Open-Meteo is free and needs no key; this module is the only place that calls it.

const TIMEOUT_MS = 10_000;

export type Fetched<T> = { ok: true; value: T } | { ok: false; aborted: boolean };

async function getJson(
  url: string,
  event: string,
  signal?: AbortSignal,
): Promise<Fetched<unknown>> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      console.warn(event, { status: response.status });
      return { ok: false, aborted: false };
    }
    return { ok: true, value: await response.json() };
  } catch (error) {
    const aborted = signal?.aborted ?? false;
    if (!aborted) {
      console.warn(event, { error: error instanceof Error ? error.message : String(error) });
    }
    return { ok: false, aborted };
  }
}

export async function fetchForecast(
  city: Pick<City, "latitude" | "longitude">,
  signal?: AbortSignal,
): Promise<Fetched<DayForecast[]>> {
  const fetched = await getJson(forecastUrl(city), "forecast_fetch_failed", signal);
  if (!fetched.ok) return fetched;
  const days = parseForecast(fetched.value);
  if (days) return { ok: true, value: days };
  console.warn("forecast_parse_failed", { latitude: city.latitude, longitude: city.longitude });
  return { ok: false, aborted: false };
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<Fetched<City[]>> {
  if (query.trim().length < MIN_SEARCH_LENGTH) return { ok: true, value: [] };
  const fetched = await getJson(searchUrl(query.trim()), "city_search_failed", signal);
  return fetched.ok ? { ok: true, value: parseCitySearch(fetched.value) } : fetched;
}

/** The hourly forecast at many places over `hours` in one request, in the order given. */
export async function fetchRouteForecast(
  places: Pick<City, "latitude" | "longitude">[],
  hours: Span,
  signal?: AbortSignal,
): Promise<Fetched<TimedWeather[][]>> {
  if (places.length === 0) return { ok: true, value: [] };
  const url = routeForecastUrl(places, hours);
  const fetched = await getJson(url, "route_forecast_fetch_failed", signal);
  if (!fetched.ok) return fetched;
  const forecast = parseRouteForecast(fetched.value, places.length);
  if (forecast) return { ok: true, value: forecast };
  console.warn("route_forecast_parse_failed", { places: places.length });
  return { ok: false, aborted: false };
}
