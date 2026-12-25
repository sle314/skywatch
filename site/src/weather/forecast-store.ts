import { FAILED, type Fetched, fetchForecasts } from "@/weather/open-meteo";
import { placeKey } from "@/weather/open-meteo.helpers";
import {
  FRESH_MS,
  makeRoom,
  newRequest,
  type Request,
  settleAnswer,
  want,
} from "@/weather/shared-request";
import type { City, PlaceForecast } from "@/weather/types";

/** A place's forecast being fetched or fetched. */
type Entry = { at: number; forecast: Promise<Fetched<PlaceForecast>>; request: Request };

// Each place is asked once however many views show it; failures are forgotten so a retry asks.
const cache = new Map<string, Entry>();

function whileFresh(
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<PlaceForecast>>,
  signal?: AbortSignal,
): Promise<Fetched<PlaceForecast>> {
  const cached = cache.get(key);
  let entry: Entry;
  if (cached && now - cached.at < FRESH_MS) {
    // Map order is use order, so the least recently used come first when making room.
    cache.delete(key);
    cache.set(key, cached);
    entry = cached;
  } else {
    makeRoom(cache, now, Number.POSITIVE_INFINITY);
    entry = fetchInto(key, now, fetch);
  }
  want(entry.request, signal, () => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return entry.forecast;
}

function fetchInto(
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<PlaceForecast>>,
): Entry {
  const request = newRequest();
  // A stale request failing late must not drop the fresher one that replaced it.
  const settle = (result: Fetched<PlaceForecast>) => {
    request.settled = true;
    if (!result.ok && cache.get(key) === entry) cache.delete(key);
    return result;
  };
  const forecast = settleAnswer(fetch(request.calledOff.signal), settle);
  const entry: Entry = { at: now, forecast, request };
  cache.set(key, entry);
  return entry;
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
  return whileFresh(placeKey(place), now, (calledOff) => gathered(place, calledOff), signal);
}
