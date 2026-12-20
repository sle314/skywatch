import {
  FORECAST_PLACES_PER_REQUEST,
  forecastUrl,
  inRequests,
  MIN_SEARCH_LENGTH,
  parseCitySearch,
  parseForecasts,
  parseRouteForecast,
  ROUTE_PLACES_PER_REQUEST,
  routeForecastUrl,
  type Span,
  searchUrl,
} from "@/weather/open-meteo.helpers";
import type { City, DayForecast, TimedWeather } from "@/weather/types";

// Open-Meteo is free and needs no key; this module is the only place that calls it.

const TIMEOUT_MS = 10_000;

/** Open-Meteo asks for fewer than 4 requests at a time from one IP. */
const MAX_CONCURRENT_REQUESTS = 3;

export type Fetched<T> = { ok: true; value: T } | { ok: false; aborted: boolean };

/** A fetch that failed, rather than one its caller called off. */
export const FAILED: Fetched<never> = { ok: false, aborted: false };

/** `ask` for every batch, at most `MAX_CONCURRENT_REQUESTS` at a time, each answer arriving on
 * its own. A batch whose `ask` throws is answered `failed(batch)`, so the batches queued behind
 * it are still asked. */
function fewAtATime<T, R>(
  batches: T[],
  ask: (batch: T) => Promise<R>,
  { event, failed }: { event: string; failed: (batch: T) => R },
) {
  const lanes: Promise<unknown>[] = [];
  return batches.map((batch, index) => {
    const lane = index % MAX_CONCURRENT_REQUESTS;
    const answer = (lanes[lane] ?? Promise.resolve())
      .then(() => ask(batch))
      .catch((error: unknown) => {
        console.error(event, { error: error instanceof Error ? error.message : String(error) });
        return failed(batch);
      });
    lanes[lane] = answer;
    return { batch, answer };
  });
}

/** What `getJson` answers: `refused` when Open-Meteo turned the request itself down (a 4xx), as
 * it does for a whole request when one of its places is out of range. */
type Answer = { ok: true; value: unknown } | { ok: false; aborted: boolean; refused: boolean };

const notFetched = ({ aborted }: { aborted: boolean }): Fetched<never> =>
  aborted ? { ok: false, aborted } : FAILED;

async function getJson(url: string, event: string, signal?: AbortSignal): Promise<Answer> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      console.warn(event, { status: response.status });
      const refused = response.status >= 400 && response.status < 500;
      return { ok: false, aborted: false, refused };
    }
    return { ok: true, value: await response.json() };
  } catch (error) {
    const aborted = signal?.aborted ?? false;
    if (!aborted) {
      console.warn(event, { error: error instanceof Error ? error.message : String(error) });
    }
    return { ok: false, aborted, refused: false };
  }
}

async function fetchForecastBatch(
  places: Pick<City, "latitude" | "longitude">[],
  signal?: AbortSignal,
): Promise<Fetched<DayForecast[]>[]> {
  const fetched = await getJson(forecastUrl(places), "forecast_fetch_failed", signal);
  if (!fetched.ok && fetched.refused && places.length > 1) return askEachAlone(places, signal);
  if (!fetched.ok) return places.map(() => notFetched(fetched));
  const forecasts = parseForecasts(fetched.value, places.length);
  if (!forecasts) {
    console.warn("forecast_parse_failed", { places: places.length });
    return places.map(() => FAILED);
  }
  return places.map((place, index) => {
    const days = forecasts[index];
    if (days) return { ok: true, value: days };
    console.warn("forecast_parse_failed", { latitude: place.latitude, longitude: place.longitude });
    return FAILED;
  });
}

/** Each place asked on its own, in turn so its lane still sends one request at a time, so only
 * a place Open-Meteo refuses fails. */
async function askEachAlone(
  places: Pick<City, "latitude" | "longitude">[],
  signal?: AbortSignal,
): Promise<Fetched<DayForecast[]>[]> {
  const forecasts: Fetched<DayForecast[]>[] = [];
  for (const place of places) forecasts.push(...(await fetchForecastBatch([place], signal)));
  return forecasts;
}

/** Each place's whole forecast, in the order given, asked `FORECAST_PLACES_PER_REQUEST` places
 * a request and answered as its request arrives; a place fails with its request, or alone when
 * its own answer can't be read or Open-Meteo refuses it. */
export function fetchForecasts(
  places: Pick<City, "latitude" | "longitude">[],
  signal?: AbortSignal,
): Promise<Fetched<DayForecast[]>>[] {
  const requests = fewAtATime(
    inRequests(places, FORECAST_PLACES_PER_REQUEST),
    (batch) => fetchForecastBatch(batch, signal),
    { event: "forecast_fetch_threw", failed: (batch) => batch.map(() => FAILED) },
  );
  return requests.flatMap(({ batch, answer }) =>
    batch.map((_, index) => answer.then((forecasts) => forecasts[index] ?? FAILED)),
  );
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<Fetched<City[]>> {
  if (query.trim().length < MIN_SEARCH_LENGTH) return { ok: true, value: [] };
  const fetched = await getJson(searchUrl(query.trim()), "city_search_failed", signal);
  return fetched.ok ? { ok: true, value: parseCitySearch(fetched.value) } : notFetched(fetched);
}

async function fetchRouteBatch(
  places: Pick<City, "latitude" | "longitude">[],
  days: Span,
  signal?: AbortSignal,
): Promise<Fetched<TimedWeather[][]>> {
  const url = routeForecastUrl(places, days);
  const fetched = await getJson(url, "route_forecast_fetch_failed", signal);
  if (!fetched.ok) return notFetched(fetched);
  const forecast = parseRouteForecast(fetched.value, places.length);
  if (forecast) return { ok: true, value: forecast };
  console.warn("route_forecast_parse_failed", { places: places.length });
  return FAILED;
}

/** The hourly forecast at many places over `days`, in the order given, asked
 * `ROUTE_PLACES_PER_REQUEST` places a request; it fails if any batch does. */
export async function fetchRouteForecast(
  places: Pick<City, "latitude" | "longitude">[],
  days: Span,
  signal?: AbortSignal,
): Promise<Fetched<TimedWeather[][]>> {
  const requests = fewAtATime(
    inRequests(places, ROUTE_PLACES_PER_REQUEST),
    (batch) => fetchRouteBatch(batch, days, signal),
    { event: "route_forecast_fetch_threw", failed: () => FAILED },
  );
  const answers = await Promise.all(requests.map(({ answer }) => answer));
  const value: TimedWeather[][] = [];
  for (const answer of answers) {
    if (!answer.ok) return answer;
    value.push(...answer.value);
  }
  return { ok: true, value };
}
