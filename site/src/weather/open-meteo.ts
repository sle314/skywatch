import { concurrencyLimiter, type SlotOptions } from "@/shared/concurrency-limiter";
import { errorMessage } from "@/shared/error-message";
import { fetchJson } from "@/shared/fetch-json";
import {
  type CardDates,
  cardForecast,
  cardForecastUrl,
  ELEVATION_POINTS_PER_REQUEST,
  elevationUrl,
  FORECAST_PLACES_PER_REQUEST,
  forecastUrl,
  inRequests,
  localDatesCovering,
  MIN_SEARCH_LENGTH,
  type PlaceHours,
  parseCitySearch,
  parseElevations,
  parseForecasts,
  parseRouteForecast,
  routeForecastUrl,
  routePlacesPerRequest,
  type Span,
  searchUrl,
} from "@/weather/open-meteo.helpers";
import type { CardForecast, City, PlaceForecast } from "@/weather/types";

// Open-Meteo is free and needs no key; this module is the only place that calls it.

const TIMEOUT_MS = 10_000;

/** Open-Meteo asks for fewer than 4 requests at a time from one IP; every request from this page
 * shares these, whichever view asked (another tab has its own). */
const requestSlots = concurrencyLimiter(3);

export type Fetched<T> = { ok: true; value: T } | { ok: false; aborted: boolean };

/** A fetch that failed, rather than one its caller called off. */
export const FAILED: Fetched<never> = { ok: false, aborted: false };

/** `ask` for every batch, each answer arriving on its own. A batch whose `ask` throws is answered
 * `failed(batch)`, so the batches queued behind it are still asked. */
function askEach<T, R>(
  batches: T[],
  ask: (batch: T) => Promise<R>,
  { event, failed }: { event: string; failed: (batch: T) => R },
) {
  return batches.map((batch) => ({
    batch,
    answer: ask(batch).catch((error: unknown) => {
      console.error(event, { error: errorMessage(error) });
      return failed(batch);
    }),
  }));
}

/** Every batch's answer joined in order, or the first that failed. */
async function allAnswered<T>(
  requests: { answer: Promise<Fetched<T[]>> }[],
): Promise<Fetched<T[]>> {
  const answers = await Promise.all(requests.map(({ answer }) => answer));
  const value: T[] = [];
  for (const answer of answers) {
    if (!answer.ok) return answer;
    value.push(...answer.value);
  }
  return { ok: true, value };
}

/** What `getJson` answers: `badRequest` when Open-Meteo answered 400, as it does for a whole
 * request when one of its places is out of range. */
type Answer = { ok: true; value: unknown } | { ok: false; aborted: boolean; badRequest: boolean };

const notFetched = ({ aborted }: { aborted: boolean }): Fetched<never> =>
  aborted ? { ok: false, aborted } : FAILED;

async function getJson(url: string, event: string, slot: SlotOptions = {}): Promise<Answer> {
  const { signal } = slot;
  try {
    return await requestSlots.run(async (): Promise<Answer> => {
      // Asked once a slot is free, so waiting in this page's queue never times a request out.
      const fetched = await fetchJson(url, { signal, timeoutMs: TIMEOUT_MS });
      if (fetched.ok) return { ok: true, value: fetched.json };
      switch (fetched.failed) {
        case "status":
        case "unreadable":
          console.warn(event, { status: fetched.status });
          return { ok: false, aborted: false, badRequest: fetched.status === 400 };
        case "network":
          if (!fetched.aborted) console.warn(event, { error: errorMessage(fetched.error) });
          return { ok: false, aborted: fetched.aborted, badRequest: false };
      }
    }, slot);
  } catch (error) {
    const aborted = signal?.aborted ?? false;
    if (!aborted) {
      console.warn(event, { error: errorMessage(error) });
    }
    return { ok: false, aborted, badRequest: false };
  }
}

/** A place asked for its whole forecast, its `signal` aborting once no one wants it. */
export type AskedPlace = Pick<City, "latitude" | "longitude"> & { signal?: AbortSignal };

/** A signal that aborts once every one of `signals` has, or never if one is missing: a request
 * several places share is called off only when none of them is still wanted. */
function onceAllAborted(signals: (AbortSignal | undefined)[]): AbortSignal | undefined {
  if (signals.some((signal) => signal === undefined)) return undefined;
  const all = new AbortController();
  let left = signals.length;
  const leave = () => {
    left--;
    if (left === 0) all.abort();
  };
  for (const signal of signals) {
    if (signal?.aborted) leave();
    else signal?.addEventListener("abort", leave, { once: true });
  }
  return all.signal;
}

type ForecastUrl = (places: AskedPlace[]) => string;

async function fetchForecastBatch(
  places: AskedPlace[],
  url: ForecastUrl,
): Promise<Fetched<PlaceForecast>[]> {
  const signal = onceAllAborted(places.map((place) => place.signal));
  const fetched = await getJson(url(places), "forecast_fetch_failed", { signal });
  if (!fetched.ok && fetched.badRequest && places.length > 1) return askEachAlone(places, url);
  if (!fetched.ok) return places.map(() => notFetched(fetched));
  const forecasts = parseForecasts(fetched.value, places.length);
  if (!forecasts) {
    console.warn("forecast_parse_failed", { places: places.length });
    return places.map(() => FAILED);
  }
  return places.map((place, index) => {
    const forecast = forecasts[index];
    if (forecast) return { ok: true, value: forecast };
    console.warn("forecast_parse_failed", { latitude: place.latitude, longitude: place.longitude });
    return FAILED;
  });
}

/** Each place asked on its own, one after another, so only the place out of range fails. */
async function askEachAlone(
  places: AskedPlace[],
  url: ForecastUrl,
): Promise<Fetched<PlaceForecast>[]> {
  const forecasts: Fetched<PlaceForecast>[] = [];
  for (const place of places) forecasts.push(...(await fetchForecastBatch([place], url)));
  return forecasts;
}

function fetchEachForecast(places: AskedPlace[], url: ForecastUrl) {
  const requests = askEach(
    inRequests(places, FORECAST_PLACES_PER_REQUEST),
    (batch) => fetchForecastBatch(batch, url),
    { event: "forecast_fetch_threw", failed: (batch) => batch.map(() => FAILED) },
  );
  return requests.flatMap(({ batch, answer }) =>
    batch.map((_, index) => answer.then((forecasts) => forecasts[index] ?? FAILED)),
  );
}

/** Each place's whole forecast, in the order given, asked `FORECAST_PLACES_PER_REQUEST` places
 * a request and answered as its request arrives; a place fails with its request, or alone when
 * its own answer can't be read or it is out of range. A request is called off once every one of
 * its places' signals has aborted. */
export function fetchForecasts(places: AskedPlace[]): Promise<Fetched<PlaceForecast>>[] {
  return fetchEachForecast(places, forecastUrl);
}

/** What day cards show at each place over `dates`, asked and answered as `fetchForecasts`. */
export function fetchCardForecasts(
  places: AskedPlace[],
  dates: CardDates,
): Promise<Fetched<CardForecast>>[] {
  return fetchEachForecast(places, (batch) => cardForecastUrl(batch, dates)).map((answer) =>
    answer.then((result) =>
      result.ok ? { ok: true, value: cardForecast(result.value, Date.now()) } : result,
    ),
  );
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<Fetched<City[]>> {
  if (query.trim().length < MIN_SEARCH_LENGTH) return { ok: true, value: [] };
  // Someone is typing it: it goes ahead of forecast batches waiting for a slot.
  const fetched = await getJson(searchUrl(query.trim()), "city_search_failed", {
    signal,
    first: true,
  });
  return fetched.ok ? { ok: true, value: parseCitySearch(fetched.value) } : notFetched(fetched);
}

async function fetchElevationBatch(
  points: Pick<City, "latitude" | "longitude">[],
  signal?: AbortSignal,
): Promise<Fetched<(number | null)[]>> {
  const fetched = await getJson(elevationUrl(points), "elevation_fetch_failed", { signal });
  if (!fetched.ok) return notFetched(fetched);
  const heights = parseElevations(fetched.value, points.length);
  if (heights) return { ok: true, value: heights };
  console.warn("elevation_parse_failed", { points: points.length });
  return FAILED;
}

/** The ground's height in metres at each point, in the order given, asked
 * `ELEVATION_POINTS_PER_REQUEST` points a request; a failed request is asked once more, and its
 * points' heights are null if it fails again, as is a height the answer gives no number for. It
 * fails only when no request is answered, and `signal` calls off every request not yet answered. */
export async function fetchElevations(
  points: Pick<City, "latitude" | "longitude">[],
  signal?: AbortSignal,
): Promise<Fetched<(number | null)[]>> {
  const ask = (batch: Pick<City, "latitude" | "longitude">[]) => fetchElevationBatch(batch, signal);
  const requests = askEach(
    inRequests(points, ELEVATION_POINTS_PER_REQUEST),
    async (batch) => {
      const first = await ask(batch);
      return first.ok || first.aborted ? first : ask(batch);
    },
    { event: "elevation_fetch_threw", failed: () => FAILED },
  );
  const answers = await Promise.all(requests.map(({ answer }) => answer));
  if (answers.some((answer) => !answer.ok && answer.aborted)) return { ok: false, aborted: true };
  if (answers.length > 0 && !answers.some((answer) => answer.ok)) return FAILED;
  return {
    ok: true,
    value: requests.flatMap(({ batch }, index) => {
      const answer = answers[index];
      return answer?.ok ? answer.value : batch.map(() => null);
    }),
  };
}

async function fetchRouteBatch(
  places: Pick<City, "latitude" | "longitude">[],
  dates: Span,
  signal?: AbortSignal,
): Promise<Fetched<PlaceHours[]>> {
  const url = routeForecastUrl(places, dates);
  const fetched = await getJson(url, "route_forecast_fetch_failed", { signal });
  if (!fetched.ok) return notFetched(fetched);
  const forecast = parseRouteForecast(fetched.value, places.length);
  if (forecast) return { ok: true, value: forecast };
  console.warn("route_forecast_parse_failed", { places: places.length });
  return FAILED;
}

/** The hourly forecast at many places over at least the UTC `days`, in the order given, with
 * each place's zone, asked `routePlacesPerRequest` places a request; it fails if any batch does,
 * and `signal` calls off every batch not yet answered. */
export async function fetchRouteForecast(
  places: Pick<City, "latitude" | "longitude">[],
  days: Span,
  signal?: AbortSignal,
  now = Date.now(),
): Promise<Fetched<PlaceHours[]>> {
  const dates = localDatesCovering(days, now);
  const requests = askEach(
    inRequests(places, routePlacesPerRequest(dates)),
    (batch) => fetchRouteBatch(batch, dates, signal),
    { event: "route_forecast_fetch_threw", failed: () => FAILED },
  );
  return allAnswered(requests);
}
