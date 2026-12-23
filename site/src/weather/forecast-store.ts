import { FAILED, type Fetched, fetchForecasts, fetchRouteForecast } from "@/weather/open-meteo";
import { placeKey, routeForecastKey, type Span } from "@/weather/open-meteo.helpers";
import type { City, PlaceForecast, TimedWeather } from "@/weather/types";

/** How long a fetched forecast is reused; Open-Meteo updates its models about hourly. */
export const FRESH_MS = 10 * 60 * 1000;

/** A forecast being fetched or fetched, with how many callers still want it while it is on its
 * way: called off once none does. */
type Entry<T> = {
  at: number;
  forecast: Promise<Fetched<T>>;
  wanted: number;
  settled: boolean;
  calledOff: AbortController;
};

/** How many route forecasts are kept: each holds every stop's hours, up to 16 days of them. */
export const ROUTES_KEPT = 8;

// Each place is asked once however many views show it; failures are forgotten so a retry asks.
const cache = new Map<string, Entry<PlaceForecast>>();
const routeCache = new Map<string, Entry<TimedWeather[][]>>();

function whileFresh<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<T>>,
  { signal, kept = Number.POSITIVE_INFINITY }: { signal?: AbortSignal; kept?: number } = {},
): Promise<Fetched<T>> {
  const cached = entries.get(key);
  let entry: Entry<T>;
  if (cached && now - cached.at < FRESH_MS) {
    // Map order is use order, so the least recently used come first when making room.
    entries.delete(key);
    entries.set(key, cached);
    entry = cached;
  } else {
    makeRoom(entries, now, kept - 1);
    entry = fetchInto(entries, key, now, fetch);
  }
  want(entries, key, entry, signal);
  return entry.forecast;
}

/** Drops answered forecasts gone stale, then the least recently used answered ones beyond
 * `room`; one still on its way has callers waiting for it, so it stays. */
function makeRoom<T>(entries: Map<string, Entry<T>>, now: number, room: number) {
  for (const [key, entry] of entries) {
    if (entry.settled && now - entry.at >= FRESH_MS) entries.delete(key);
  }
  let excess = entries.size - room;
  for (const [key, entry] of entries) {
    if (excess <= 0) return;
    if (!entry.settled) continue;
    entries.delete(key);
    excess--;
  }
}

function fetchInto<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<T>>,
): Entry<T> {
  const calledOff = new AbortController();
  // A stale request failing late must not drop the fresher one that replaced it.
  const settle = (result: Fetched<T>) => {
    entry.settled = true;
    if (!result.ok && entries.get(key) === entry) entries.delete(key);
    return result;
  };
  const forecast = fetch(calledOff.signal).then(settle, (error: unknown) => {
    console.error("forecast_load_threw", {
      error: error instanceof Error ? error.message : String(error),
    });
    return settle(FAILED);
  });
  const entry: Entry<T> = { at: now, forecast, wanted: 0, settled: false, calledOff };
  entries.set(key, entry);
  return entry;
}

/** Counts a caller in until its `signal` aborts (a caller without one wants it for good); the
 * last to leave before the answer calls the request off, freeing its slots, and drops it at once
 * so the next caller asks afresh. */
function want<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  entry: Entry<T>,
  signal?: AbortSignal,
) {
  if (entry.settled) return;
  entry.wanted++;
  const leave = () => {
    entry.wanted--;
    if (entry.wanted > 0 || entry.settled) return;
    if (entries.get(key) === entry) entries.delete(key);
    entry.calledOff.abort();
  };
  if (signal?.aborted) leave();
  else signal?.addEventListener("abort", leave, { once: true });
}

type Place = Pick<City, "latitude" | "longitude">;

/** How long places asked for are gathered into one request. A comparison's rows each ask for
 * their own place as they appear and again on each refresh, all within a few milliseconds, and
 * Open-Meteo asks for few requests at a time from one viewer. Each place still weighs the same
 * against the free limit, gathered or not. */
const GATHER_MS = 50;

let gathering: {
  place: Place;
  calledOff: AbortSignal;
  answer: (forecast: Fetched<PlaceForecast> | Promise<Fetched<PlaceForecast>>) => void;
}[] = [];

const CALLED_OFF: Fetched<never> = { ok: false, aborted: true };

function askGathered() {
  // A place called off while gathering is not asked at all.
  const asked = gathering.filter(({ calledOff, answer }) => {
    if (calledOff.aborted) answer(CALLED_OFF);
    return !calledOff.aborted;
  });
  gathering = [];
  const forecasts = fetchForecasts(
    asked.map(({ place, calledOff }) => ({ ...place, signal: calledOff })),
  );
  asked.forEach(({ answer }, index) => {
    answer(forecasts[index] ?? FAILED);
  });
}

const gathered = (place: Place, calledOff: AbortSignal) =>
  new Promise<Fetched<PlaceForecast>>((answer) => {
    if (gathering.length === 0) setTimeout(askGathered, GATHER_MS);
    gathering.push({ place, calledOff, answer });
  });

/** A place's whole forecast, asked together with the other places asked for at the same time;
 * called off, while it waits, once every caller still waiting for it has aborted its `signal`
 * (a request shared with other places goes on while one of them is still wanted). */
export function loadForecast(
  place: Place,
  { now = Date.now(), signal }: { now?: number; signal?: AbortSignal } = {},
): Promise<Fetched<PlaceForecast>> {
  return whileFresh(cache, placeKey(place), now, (calledOff) => gathered(place, calledOff), {
    signal,
  });
}

/** The hourly forecast at the places along a route, shared and refreshed like a city's; called
 * off once every caller still waiting for it has aborted its `signal`. */
export function loadRouteForecast(
  places: Place[],
  days: Span,
  { now = Date.now(), signal }: { now?: number; signal?: AbortSignal } = {},
): Promise<Fetched<TimedWeather[][]>> {
  return whileFresh(
    routeCache,
    routeForecastKey(places, days),
    now,
    (calledOff) => fetchRouteForecast(places, days, calledOff),
    { signal, kept: ROUTES_KEPT },
  );
}
