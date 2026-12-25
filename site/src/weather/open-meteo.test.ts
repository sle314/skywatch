import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FAILED,
  fetchElevations,
  fetchForecasts,
  fetchRouteForecast,
  searchCities,
} from "@/weather/open-meteo";
import {
  allForecastDays,
  ELEVATION_POINTS_PER_REQUEST,
  FORECAST_PLACES_PER_REQUEST,
  ROUTE_PLACES_PER_REQUEST,
} from "@/weather/open-meteo.helpers";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };

const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };

/** Answers each place asked about with one hour whose temperature is the place's latitude. */
const fakeOpenMeteo = () =>
  vi.fn(async (url: string) => {
    const latitudes = (new URL(url).searchParams.get("latitude") ?? "").split(",").map(Number);
    return Response.json(
      latitudes.map((latitude) => ({
        hourly: {
          time: [days.from / 1000],
          temperature_2m: [latitude],
          weather_code: [0],
          precipitation: [0],
        },
      })),
    );
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchRouteForecast", () => {
  const places = Array.from({ length: ROUTE_PLACES_PER_REQUEST * 2 + 5 }, (_, index) => ({
    latitude: index % 90,
    longitude: 15,
  }));

  it("asks a batch of places at a time and joins the answers in order", async () => {
    const fetch = fakeOpenMeteo();
    vi.stubGlobal("fetch", fetch);
    const result = await fetchRouteForecast(places, days);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(result.ok && result.value.map((place) => place.hours[0]?.temperature)).toEqual(
      places.map((place) => place.latitude),
    );
  });

  it("asks fewer places a request over more days", async () => {
    const fetch = fakeOpenMeteo();
    vi.stubGlobal("fetch", fetch);
    const result = await fetchRouteForecast(
      places,
      allForecastDays(days.from),
      undefined,
      days.from,
    );
    expect(fetch).toHaveBeenCalledTimes(7);
    expect(result.ok && result.value.map((place) => place.hours[0]?.temperature)).toEqual(
      places.map((place) => place.latitude),
    );
  });

  it("fails when any batch does", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const answer = fakeOpenMeteo();
    const fetch = vi.fn(async (url: string) =>
      fetch.mock.calls.length === 2 ? new Response("", { status: 500 }) : answer(url),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await fetchRouteForecast(places, days)).toEqual({ ok: false, aborted: false });
  });

  it("asks nothing for no places", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await fetchRouteForecast([], days)).toEqual({ ok: true, value: [] });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("fetchElevations", () => {
  const points = Array.from({ length: ELEVATION_POINTS_PER_REQUEST + 5 }, (_, index) => ({
    latitude: index % 90,
    longitude: 15,
  }));
  /** Answers each point with its latitude times 10 as its height. */
  const fakeElevation = () =>
    vi.fn(async (url: string) => {
      const latitudes = (new URL(url).searchParams.get("latitude") ?? "").split(",").map(Number);
      return Response.json({ elevation: latitudes.map((latitude) => latitude * 10) });
    });

  it("asks up to 100 points a request and joins the heights in order", async () => {
    const fetch = fakeElevation();
    vi.stubGlobal("fetch", fetch);
    const result = await fetchElevations(points);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/v1/elevation?");
    expect(result).toEqual({ ok: true, value: points.map((point) => point.latitude * 10) });
  });

  it("asks a failed request once more, keeping the requests answered", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = fakeElevation();
    fetch.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchElevations(points)).toEqual({
      ok: true,
      value: points.map((point) => point.latitude * 10),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("leaves a request's heights unknown when it fails twice, failing only when all do", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const answer = fakeElevation();
    const fetch = vi.fn(async (url: string) =>
      new URL(url).searchParams.get("latitude")?.startsWith("0.")
        ? new Response("{}", { status: 500 })
        : answer(url),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await fetchElevations(points);
    expect(result).toEqual({
      ok: true,
      value: points.map((point, index) =>
        index < ELEVATION_POINTS_PER_REQUEST ? null : point.latitude * 10,
      ),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ elevation: [1] })),
    );
    expect(await fetchElevations(points.slice(0, 3))).toEqual(FAILED);
    expect(console.warn).toHaveBeenCalledWith("elevation_parse_failed", { points: 3 });
  });

  it("answers aborted once its signal calls it off", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        init?.signal?.throwIfAborted();
        return Response.json({ elevation: [1] });
      }),
    );
    const called = new AbortController();
    called.abort();
    expect(await fetchElevations(points.slice(0, 1), called.signal)).toEqual({
      ok: false,
      aborted: true,
    });
  });
});

describe("fetchForecasts", () => {
  const places = Array.from({ length: FORECAST_PLACES_PER_REQUEST + 2 }, (_, index) => ({
    latitude: index,
    longitude: 15,
  }));

  /** Answers every place with Lisbon's forecast, except latitude 1, which gets no hours. */
  const answer = (url: string) => {
    const latitudes = (new URL(url).searchParams.get("latitude") ?? "").split(",");
    return Response.json(latitudes.map((latitude) => (latitude === "1.0000" ? {} : lisbon)));
  };

  it("asks a batch at a time, and a place whose answer can't be read fails alone", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async (url: string) => answer(url));
    vi.stubGlobal("fetch", fetch);
    const forecasts = await Promise.all(fetchForecasts(places));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(forecasts.map((forecast) => forecast.ok)).toEqual(
      places.map((place) => place.latitude !== 1),
    );
  });

  it("fails a whole batch whose answer holds the wrong number of places, warning once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([lisbon])),
    );
    const forecasts = await Promise.all(fetchForecasts(places.slice(0, 3)));
    expect(forecasts.map((forecast) => forecast.ok)).toEqual([false, false, false]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("asks for a hundred places in five requests, at most three at a time, in order", async () => {
    let open = 0;
    let mostOpen = 0;
    const fetch = vi.fn(async (url: string) => {
      open++;
      mostOpen = Math.max(mostOpen, open);
      // Later requests answer first, so the order comes from the batches, not the answers.
      await new Promise((resolve) => setTimeout(resolve, 10 - fetch.mock.calls.length));
      open--;
      return answer(url);
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const hundred = Array.from({ length: 100 }, (_, index) => ({ latitude: index, longitude: 15 }));
    const forecasts = await Promise.all(fetchForecasts(hundred));
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(mostOpen).toBe(3);
    expect(forecasts.map((forecast) => forecast.ok)).toEqual(
      hundred.map((place) => place.latitude !== 1),
    );
  });

  it("answers a request's places as it arrives, before a slower request's", async () => {
    let answerSlow = () => {};
    const fetch = vi.fn(async (url: string) => {
      if (fetch.mock.calls.length === 2) {
        await new Promise<void>((resolve) => {
          answerSlow = resolve;
        });
      }
      return answer(url);
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const forecasts = fetchForecasts(places);
    const first = await forecasts[0];
    expect(first?.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    let lastAnswered = false;
    void forecasts.at(-1)?.then(() => {
      lastAnswered = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lastAnswered).toBe(false);
    answerSlow();
    expect((await forecasts.at(-1))?.ok).toBe(true);
  });

  it("fails the places of a request that throws, and still asks those queued behind it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const unreadable = {
      get hourly() {
        throw new Error("unreadable");
      },
    };
    const fetch = vi.fn(async (url: string) => {
      const response = answer(url);
      if (fetch.mock.calls.length === 1) {
        const locations = Array.from({ length: FORECAST_PLACES_PER_REQUEST }, () => unreadable);
        vi.spyOn(response, "json").mockResolvedValue(locations);
      }
      return response;
    });
    vi.stubGlobal("fetch", fetch);
    const many = Array.from({ length: FORECAST_PLACES_PER_REQUEST * 6 }, (_, index) => ({
      latitude: index + 2,
      longitude: 15,
    }));
    const forecasts = await Promise.all(fetchForecasts(many));
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(forecasts.map((forecast) => forecast.ok)).toEqual(
      many.map((_, index) => index >= FORECAST_PLACES_PER_REQUEST),
    );
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("asks each place alone when Open-Meteo refuses their request, so only the bad one fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const outOfRange = (url: string) =>
      new URL(url).searchParams.get("latitude")?.includes("95.0000");
    const fetch = vi.fn(async (url: string) =>
      outOfRange(url) ? new Response("{}", { status: 400 }) : answer(url),
    );
    vi.stubGlobal("fetch", fetch);
    const asked = [2, 95, 3].map((latitude) => ({ latitude, longitude: 15 }));
    const forecasts = await Promise.all(fetchForecasts(asked));
    expect(forecasts.map((forecast) => forecast.ok)).toEqual([true, false, true]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("fails a request Open-Meteo answers 429 at once, without asking each place alone", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    const forecasts = await Promise.all(fetchForecasts(places.slice(0, 3)));
    expect(forecasts).toEqual([FAILED, FAILED, FAILED]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("calls off a waiting request once none of its places is wanted, not before", async () => {
    // Three slow requests hold every slot, so the ones asked next wait.
    const held: (() => void)[] = [];
    const fetch = vi.fn(async (url: string) => {
      if (fetch.mock.calls.length <= 3) await new Promise<void>((resolve) => held.push(resolve));
      return answer(url);
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const busy = [2, 3, 4].flatMap((latitude) => fetchForecasts([{ latitude, longitude: 15 }]));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    const [alone, shared, still] = [
      new AbortController(),
      new AbortController(),
      new AbortController(),
    ];
    const [dropped] = fetchForecasts([{ latitude: 5, longitude: 15, signal: alone.signal }]);
    const kept = fetchForecasts([
      { latitude: 6, longitude: 15, signal: shared.signal },
      { latitude: 7, longitude: 15, signal: still.signal },
    ]);
    alone.abort();
    shared.abort();
    expect(await dropped).toEqual({ ok: false, aborted: true });
    for (const answerHeld of held) answerHeld();
    await Promise.all([...busy, ...kept]);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(new URL(String(fetch.mock.calls[3]?.[0])).searchParams.get("latitude")).toBe(
      "6.0000,7.0000",
    );
  });

  it("fails every place of a request that fails, and only those", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async (url: string) =>
      fetch.mock.calls.length === 1 ? new Response("", { status: 500 }) : answer(url),
    );
    vi.stubGlobal("fetch", fetch);
    const forecasts = await Promise.all(fetchForecasts(places));
    expect(forecasts.filter((forecast) => !forecast.ok)).toHaveLength(FORECAST_PLACES_PER_REQUEST);
    expect(forecasts.slice(FORECAST_PLACES_PER_REQUEST).every((forecast) => forecast.ok)).toBe(
      true,
    );
  });
});

describe("requests at a time", () => {
  it("never has more than three open across the calls of every view", async () => {
    let open = 0;
    let mostOpen = 0;
    const answer = fakeOpenMeteo();
    const fetch = vi.fn(async (url: string) => {
      open++;
      mostOpen = Math.max(mostOpen, open);
      await new Promise((resolve) => setTimeout(resolve, 5));
      open--;
      return answer(url);
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const along = Array.from({ length: ROUTE_PLACES_PER_REQUEST * 3 }, (_, index) => ({
      latitude: index % 90,
      longitude: 15,
    }));
    const compared = Array.from({ length: FORECAST_PLACES_PER_REQUEST * 3 }, (_, index) => ({
      latitude: index % 90,
      longitude: 20,
    }));
    await Promise.all([
      fetchRouteForecast(along, days),
      fetchRouteForecast(along, allForecastDays(days.from)),
      ...fetchForecasts(compared),
    ]);
    expect(fetch.mock.calls.length).toBeGreaterThan(6);
    expect(mostOpen).toBe(3);
  });

  it("never sends a request called off while it waits, and frees the slot of one called off", async () => {
    const answers: (() => void)[] = [];
    const fetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          answers.push(() => resolve(Response.json({ results: [] })));
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const busy = [1, 2].map(() => searchCities("Lisbon"));
    const calledOff = new AbortController();
    const inFlight = searchCities("Lisbon", calledOff.signal);
    const waiting = new AbortController();
    const queued = searchCities("Oslo", waiting.signal);
    const next = searchCities("Porto");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledTimes(3);

    waiting.abort();
    expect(await queued).toEqual({ ok: false, aborted: true });
    calledOff.abort();
    expect(await inFlight).toEqual({ ok: false, aborted: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch.mock.calls.map(([url]) => new URL(url).searchParams.get("name"))).toEqual([
      "Lisbon",
      "Lisbon",
      "Lisbon",
      "Porto",
    ]);
    for (const answer of answers) answer();
    expect(await Promise.all([...busy, next])).toEqual([
      { ok: true, value: [] },
      { ok: true, value: [] },
      { ok: true, value: [] },
    ]);
  });

  it("sends a city search ahead of the forecast batches waiting, and drops route batches called off", async () => {
    const answers: (() => void)[] = [];
    const answer = fakeOpenMeteo();
    const fetch = vi.fn(
      (url: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          answers.push(async () =>
            resolve(url.includes("search") ? Response.json({ results: [] }) : await answer(url)),
          );
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const along = Array.from({ length: ROUTE_PLACES_PER_REQUEST * 5 }, (_, index) => ({
      latitude: index % 90,
      longitude: 15,
    }));
    const calledOff = new AbortController();
    const route = fetchRouteForecast(along, days, calledOff.signal);
    const search = searchCities("Lisbon");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledTimes(3);
    answers[0]?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(String(fetch.mock.calls[3]?.[0])).toContain("search");

    calledOff.abort();
    expect(await route).toEqual({ ok: false, aborted: true });
    answers[3]?.();
    expect(await search).toEqual({ ok: true, value: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
