import { afterEach, describe, expect, it, vi } from "vitest";
import { HOUR_MS } from "@/shared/clock";
import { memoryStorage } from "@/shared/storage.fixture";
import { FAILED, type Fetched, fetchRouteForecast } from "@/weather/open-meteo";
import { allForecastDays, type PlaceHours, type Span } from "@/weather/open-meteo.helpers";
import { ROUTE_FRESH_MS } from "@/weather/route-forecast-keep.helpers";
import { loadRouteForecast, PLACE_DAYS_KEPT } from "@/weather/route-forecast-store";
import type { City, TimedWeather } from "@/weather/types";

vi.mock("@/weather/open-meteo", { spy: true });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Place = Pick<City, "latitude" | "longitude">;

const at = (iso: string) => Date.parse(iso);

/** Each hour within `days` before `until`, as Open-Meteo would answer for one place. */
function hoursOver(
  days: Span,
  { until = Number.POSITIVE_INFINITY, temperature = 10 } = {},
): TimedWeather[] {
  const hours: TimedWeather[] = [];
  for (let time = days.from; time <= days.to && time < until; time += HOUR_MS) {
    hours.push({
      time,
      temperature,
      code: 0,
      precipitation: 0,
      precipitationProbability: 0,
      windSpeed: 10,
      windGusts: null,
      humidity: 80,
    });
  }
  return hours;
}

/** A place's hours as the fakes answer them, its temperature its latitude so each differs. */
const hoursAt = (place: Place, days: Span, until?: number) =>
  hoursOver(days, { until, temperature: place.latitude });

const ZONE = "Europe/Zagreb";

/** A place's hours as the fakes answer them, with the zone they name. */
const answered = (hours: TimedWeather[]) => ({ hours, timeZone: ZONE });

/** The forecast loaded from the places' `hours`, each in the fakes' zone. */
const loaded = (...hours: TimedWeather[][]) => ({ hours, zones: hours.map(() => ZONE) });

/** Answers every place asked its hours over the days asked, none from `until` on. */
function answerAsked(until = Number.POSITIVE_INFINITY) {
  vi.mocked(fetchRouteForecast).mockImplementation(async (places, days) => ({
    ok: true,
    value: places.map((place) => answered(hoursAt(place, days, until))),
  }));
}

/** A request answered only when `answer` is called, or called off through its signal. */
function answerLater() {
  const pending = { answer: () => {}, signal: undefined as AbortSignal | undefined };
  vi.mocked(fetchRouteForecast).mockImplementationOnce(
    (places, days, signal) =>
      new Promise<Fetched<PlaceHours[]>>((resolve) => {
        pending.signal = signal;
        pending.answer = () =>
          resolve({ ok: true, value: places.map((place) => answered(hoursAt(place, days))) });
        signal?.addEventListener("abort", () => resolve({ ok: false, aborted: true }));
      }),
  );
  return pending;
}

const day = (date: string): Span => ({ from: at(`${date}T00:00Z`), to: at(`${date}T23:00Z`) });

describe("loadRouteForecast", () => {
  it("asks only the place-days not held, and answers each place exactly its days' hours", async () => {
    answerAsked(at("2026-12-23T00:00Z"));
    const now = at("2026-12-19T08:00Z");
    const zagreb = { latitude: 1, longitude: 1 };
    const graz = { latitude: 2, longitude: 1 };
    const vienna = { latitude: 3, longitude: 1 };
    const trip = { from: at("2026-12-19T00:00Z"), to: at("2026-12-20T23:00Z") };
    const all = allForecastDays(now);
    await loadRouteForecast([zagreb, graz], trip, { now });
    vi.mocked(fetchRouteForecast).mockClear();

    const advice = await loadRouteForecast([zagreb, vienna, graz], all, { now });
    expect(
      vi.mocked(fetchRouteForecast).mock.calls.map(([places, days]) => [places, days]),
    ).toEqual([
      [[zagreb, graz], { from: at("2026-12-21T00:00Z"), to: all.to }],
      [[vienna], all],
    ]);
    // Zagreb and Graz join held days to fetched ones, next to Vienna's all fetched.
    const until = at("2026-12-23T00:00Z");
    expect(advice).toEqual({
      ok: true,
      value: loaded(
        hoursAt(zagreb, all, until),
        hoursAt(vienna, all, until),
        hoursAt(graz, all, until),
      ),
    });

    vi.mocked(fetchRouteForecast).mockClear();
    expect(await loadRouteForecast([zagreb, graz], trip, { now })).toEqual({
      ok: true,
      value: loaded(hoursAt(zagreb, trip), hoursAt(graz, trip)),
    });
    // The days the answer held no hours for are held as empty days.
    await loadRouteForecast([zagreb, vienna, graz], all, { now });
    expect(fetchRouteForecast).not.toHaveBeenCalled();
  });

  it("calls a request off once every caller waiting for it has left, and asks afresh after", async () => {
    const pending = answerLater();
    const place = { latitude: 9, longitude: 9 };
    const along = [place];
    const days = day("2026-12-19");
    const [first, second] = [new AbortController(), new AbortController()];
    const firstLoad = loadRouteForecast(along, days, { now: 0, signal: first.signal });
    const secondLoad = loadRouteForecast(along, days, { now: 0, signal: second.signal });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(1);
    first.abort();
    expect(pending.signal?.aborted).toBe(false);
    second.abort();
    expect(pending.signal?.aborted).toBe(true);
    expect(await Promise.all([firstLoad, secondLoad])).toEqual([
      { ok: false, aborted: true },
      { ok: false, aborted: true },
    ]);
    answerAsked();
    expect(await loadRouteForecast(along, days, { now: 1 })).toEqual({
      ok: true,
      value: loaded(hoursAt(place, days)),
    });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(2);
  });

  it("forgets a failed request, so a retry asks, and keeps a fresher one when a stale one fails late", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const days = day("2026-12-19");
    const along = [{ latitude: 7, longitude: 7 }];
    vi.mocked(fetchRouteForecast).mockRejectedValueOnce(new Error("broken"));
    expect(await loadRouteForecast(along, days, { now: 0 })).toEqual(FAILED);
    expect(error).toHaveBeenCalledTimes(1);
    answerAsked();
    expect((await loadRouteForecast(along, days, { now: 1 })).ok).toBe(true);
    expect(fetchRouteForecast).toHaveBeenCalledTimes(2);

    let failStale = (_error: Error) => {};
    vi.mocked(fetchRouteForecast).mockReturnValueOnce(
      new Promise((_, reject) => {
        failStale = reject;
      }),
    );
    const elsewhere = [{ latitude: 8, longitude: 8 }];
    const stale = loadRouteForecast(elsewhere, days, { now: 0 });
    await loadRouteForecast(elsewhere, days, { now: ROUTE_FRESH_MS });
    failStale(new Error("late"));
    expect(await stale).toEqual(FAILED);
    vi.mocked(fetchRouteForecast).mockClear();
    expect((await loadRouteForecast(elsewhere, days, { now: ROUTE_FRESH_MS + 1 })).ok).toBe(true);
    expect(fetchRouteForecast).not.toHaveBeenCalled();
  });

  it("asks a stale place-day again, and past PLACE_DAYS_KEPT drops the least recently used settled one", async () => {
    // Far past every other test's place-days, which are then stale and dropped first.
    const now = 100 * ROUTE_FRESH_MS;
    const days = day("2026-12-19");
    const places = Array.from({ length: PLACE_DAYS_KEPT + 1 }, (_, index) => ({
      latitude: 20 + index / 1000,
      longitude: 20,
    }));
    const [first, second] = places;
    if (!first || !second) throw new Error("no places");
    const pending = answerLater();
    const load = loadRouteForecast(places, days, { now });
    // Every slot is on its way, so none was dropped to make room.
    void loadRouteForecast([first], days, { now });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(1);
    pending.answer();
    await load;

    answerAsked();
    await loadRouteForecast([first], days, { now });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(1);
    await loadRouteForecast([second], days, { now });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(2);
    await loadRouteForecast([first], days, { now: now + ROUTE_FRESH_MS });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(3);
  });

  it("a reload within 30 minutes asks nothing, after it asks again", async () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    const days = day("2026-12-19");
    const along = [{ latitude: 30, longitude: 30 }];
    const now = at("2026-12-19T08:00Z");
    /** The store and its fake client as a reloaded page has them. */
    const reload = async () => {
      vi.resetModules();
      const client = await import("@/weather/open-meteo");
      vi.mocked(client.fetchRouteForecast).mockClear();
      vi.mocked(client.fetchRouteForecast).mockImplementation(async (places, asked) => ({
        ok: true,
        value: places.map((place) => answered(hoursAt(place, asked))),
      }));
      const store = await import("@/weather/route-forecast-store");
      return { load: store.loadRouteForecast, fetch: vi.mocked(client.fetchRouteForecast) };
    };
    const first = await reload();
    const asked = await first.load(along, days, { now });
    expect(first.fetch).toHaveBeenCalledTimes(1);
    // The one write waits for the requests settling together.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const second = await reload();
    expect(await second.load(along, days, { now: now + ROUTE_FRESH_MS - 1 })).toEqual(asked);
    expect(second.fetch).not.toHaveBeenCalled();
    const third = await reload();
    await third.load(along, days, { now: now + ROUTE_FRESH_MS });
    expect(third.fetch).toHaveBeenCalledTimes(1);
  });
});
