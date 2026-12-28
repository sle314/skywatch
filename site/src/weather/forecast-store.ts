import {
  type AskedPlace,
  FAILED,
  type Fetched,
  fetchCardForecasts,
  fetchForecasts,
} from "@/weather/open-meteo";
import { type CardDates, placeKey } from "@/weather/open-meteo.helpers";
import {
  FRESH_MS,
  makeRoom,
  newRequest,
  type Request,
  settleAnswer,
  want,
} from "@/weather/shared-request";
import type { CardForecast, City, PlaceForecast } from "@/weather/types";

/** A place's forecast being fetched or fetched. */
type Entry<T> = { at: number; forecast: Promise<Fetched<T>>; request: Request };

// Each place is asked once however many views show it; failures are forgotten so a retry asks.
const cache = new Map<string, Entry<PlaceForecast>>();
const cardCache = new Map<string, Entry<CardForecast>>();

function whileFresh<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<T>>,
  signal?: AbortSignal,
): Promise<Fetched<T>> {
  const cached = entries.get(key);
  let entry: Entry<T>;
  if (cached && now - cached.at < FRESH_MS) {
    // Map order is use order, so the least recently used come first when making room.
    entries.delete(key);
    entries.set(key, cached);
    entry = cached;
  } else {
    makeRoom(entries, now, Number.POSITIVE_INFINITY);
    entry = fetchInto(entries, key, now, fetch);
  }
  want(entry.request, signal, () => {
    if (entries.get(key) === entry) entries.delete(key);
  });
  return entry.forecast;
}

function fetchInto<T>(
  entries: Map<string, Entry<T>>,
  key: string,
  now: number,
  fetch: (signal: AbortSignal) => Promise<Fetched<T>>,
): Entry<T> {
  const request = newRequest();
  // A stale request failing late must not drop the fresher one that replaced it.
  const settle = (result: Fetched<T>) => {
    request.settled = true;
    if (!result.ok && entries.get(key) === entry) entries.delete(key);
    return result;
  };
  const forecast = settleAnswer(fetch(request.calledOff.signal), settle);
  const entry: Entry<T> = { at: now, forecast, request };
  entries.set(key, entry);
  return entry;
}

type Place = Pick<City, "latitude" | "longitude">;

/** How long places asked for are gathered into one request. A comparison's rows each ask for
 * their own place as they appear and again on each refresh, all within a few milliseconds, and
 * Open-Meteo asks for few requests at a time from one viewer. Each place still weighs the same
 * against the free limit, gathered or not. */
const GATHER_MS = 50;

const CALLED_OFF: Fetched<never> = { ok: false, aborted: true };

/** Asks the places handed in within `GATHER_MS` of each other together through `ask`, then
 * calls `sent`. */
function gatherer<T>(ask: (places: AskedPlace[]) => Promise<Fetched<T>>[], sent = () => {}) {
  let gathering: {
    place: Place;
    calledOff: AbortSignal;
    answer: (forecast: Fetched<T> | Promise<Fetched<T>>) => void;
  }[] = [];

  function askGathered() {
    // A place called off while gathering is not asked at all.
    const asked = gathering.filter(({ calledOff, answer }) => {
      if (calledOff.aborted) answer(CALLED_OFF);
      return !calledOff.aborted;
    });
    gathering = [];
    const forecasts = ask(asked.map(({ place, calledOff }) => ({ ...place, signal: calledOff })));
    asked.forEach(({ answer }, index) => {
      answer(forecasts[index] ?? FAILED);
    });
    sent();
  }

  return (place: Place, calledOff: AbortSignal) =>
    new Promise<Fetched<T>>((answer) => {
      if (gathering.length === 0) setTimeout(askGathered, GATHER_MS);
      gathering.push({ place, calledOff, answer });
    });
}

const gathered = gatherer(fetchForecasts);

// One request carries one span of dates, so places are gathered per span, each gatherer going
// once its places are sent, as the span moves on daily.
const cardGatherers = new Map<string, ReturnType<typeof gatherer<CardForecast>>>();

export const datesKey = (dates: CardDates) => `${dates.from}/${dates.to}`;

function cardGathered(dates: CardDates) {
  const key = datesKey(dates);
  const known = cardGatherers.get(key);
  if (known) return known;
  const made = gatherer(
    (places) => fetchCardForecasts(places, dates),
    () => cardGatherers.delete(key),
  );
  cardGatherers.set(key, made);
  return made;
}

/** A place's whole forecast, asked together with the other places asked for at the same time;
 * called off, while it waits, once every caller still waiting for it has aborted its `signal`
 * (a request shared with other places goes on while one of them is still wanted). */
export function loadForecast(
  place: Place,
  { now = Date.now(), signal }: { now?: number; signal?: AbortSignal } = {},
): Promise<Fetched<PlaceForecast>> {
  return whileFresh(cache, placeKey(place), now, (calledOff) => gathered(place, calledOff), signal);
}

/** What a place's day cards show over `dates`, asked and called off as `loadForecast`: a
 * lighter request than the whole forecast, for comparing many places. */
export function loadCardForecast(
  place: Place,
  dates: CardDates,
  { now = Date.now(), signal }: { now?: number; signal?: AbortSignal } = {},
): Promise<Fetched<CardForecast>> {
  const key = `${placeKey(place)}@${datesKey(dates)}`;
  const ask = cardGathered(dates);
  return whileFresh(cardCache, key, now, (calledOff) => ask(place, calledOff), signal);
}
