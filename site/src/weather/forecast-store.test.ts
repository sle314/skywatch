import { afterEach, describe, expect, it, vi } from "vitest";
import { FRESH_MS, loadForecast, loadRouteForecast, ROUTES_KEPT } from "@/weather/forecast-store";
import { fetchRouteForecast } from "@/weather/open-meteo";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };

vi.mock("@/weather/open-meteo", { spy: true });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadForecast", () => {
  it("shares one request per place while it is fresh, then asks again", async () => {
    const fetch = vi.fn(async () => Response.json(lisbon));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 1, longitude: 1 };
    const [first, second] = await Promise.all([
      loadForecast(place, { now: 0 }),
      loadForecast(place, { now: 1 }),
    ]);
    expect(first.ok && second.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadForecast(place, { now: FRESH_MS });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks for the places asked at the same time in one request", async () => {
    const fetch = vi.fn(async (url: string) => {
      const count = (new URL(url).searchParams.get("latitude") ?? "").split(",").length;
      return Response.json(Array.from({ length: count }, () => lisbon));
    });
    vi.stubGlobal("fetch", fetch);
    const places = [3, 4, 5].map((latitude) => ({ latitude, longitude: 1 }));
    const forecasts = await Promise.all(places.map((place) => loadForecast(place, { now: 0 })));
    expect(forecasts.every((forecast) => forecast.ok)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get("latitude")).toBe(
      "3.0000,4.0000,5.0000",
    );
  });

  it("shares a place's forecast with spots that round to it", async () => {
    const fetch = vi.fn(async () => Response.json(lisbon));
    vi.stubGlobal("fetch", fetch);
    const near = [6.00001, 6.00002].map((latitude) => ({ latitude, longitude: 1 }));
    await Promise.all(near.map((place) => loadForecast(place, { now: 0 })));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("asks nothing for a place called off while it gathers, and afresh when asked again", async () => {
    const fetch = vi.fn(async () => Response.json(lisbon));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 8, longitude: 8 };
    const leaving = new AbortController();
    const forecast = loadForecast(place, { now: 0, signal: leaving.signal });
    leaving.abort();
    expect(await forecast).toEqual({ ok: false, aborted: true });
    expect(fetch).not.toHaveBeenCalled();
    expect((await loadForecast(place, { now: 1 })).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps asking for a place while another caller still wants it", async () => {
    const fetch = vi.fn(async () => Response.json(lisbon));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 9, longitude: 9 };
    const leaving = new AbortController();
    const first = loadForecast(place, { now: 0, signal: leaving.signal });
    const second = loadForecast(place, { now: 1, signal: new AbortController().signal });
    leaving.abort();
    expect((await second).ok).toBe(true);
    expect((await first).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("forgets a failure, so a retry asks again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 2, longitude: 2 };
    expect(await loadForecast(place, { now: 0 })).toEqual({ ok: false, aborted: false });
    await loadForecast(place, { now: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("loadRouteForecast", () => {
  const places = [{ latitude: 7, longitude: 7 }];
  const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };

  it("fails a load that throws and forgets it, so a retry asks again", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetchRouteForecast).mockRejectedValueOnce(new Error("broken"));
    expect(await loadRouteForecast(places, days, { now: 0 })).toEqual({
      ok: false,
      aborted: false,
    });
    expect(error).toHaveBeenCalledTimes(1);
    vi.mocked(fetchRouteForecast).mockResolvedValueOnce({ ok: true, value: [[]] });
    expect(await loadRouteForecast(places, days, { now: 1 })).toEqual({ ok: true, value: [[]] });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(2);
  });

  it("keeps a fresher forecast when a stale one fails late", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let failStale = (_error: Error) => {};
    vi.mocked(fetchRouteForecast).mockReturnValueOnce(
      new Promise((_, reject) => {
        failStale = reject;
      }),
    );
    const elsewhere = [{ latitude: 8, longitude: 8 }];
    const stale = loadRouteForecast(elsewhere, days, { now: 0 });
    vi.mocked(fetchRouteForecast).mockResolvedValueOnce({ ok: true, value: [[]] });
    await loadRouteForecast(elsewhere, days, { now: FRESH_MS });
    failStale(new Error("late"));
    expect(await stale).toEqual({ ok: false, aborted: false });
    vi.mocked(fetchRouteForecast).mockClear();
    expect(await loadRouteForecast(elsewhere, days, { now: FRESH_MS + 1 })).toEqual({
      ok: true,
      value: [[]],
    });
    expect(fetchRouteForecast).not.toHaveBeenCalled();
  });

  it("calls a forecast off once every caller waiting for it has left, and asks afresh after", async () => {
    let calledOff: AbortSignal | undefined;
    vi.mocked(fetchRouteForecast).mockImplementationOnce(
      (_places, _days, signal) =>
        new Promise((resolve) => {
          calledOff = signal;
          signal?.addEventListener("abort", () => resolve({ ok: false, aborted: true }));
        }),
    );
    const along = [{ latitude: 9, longitude: 9 }];
    const [first, second] = [new AbortController(), new AbortController()];
    const firstLoad = loadRouteForecast(along, days, { now: 0, signal: first.signal });
    const secondLoad = loadRouteForecast(along, days, { now: 0, signal: second.signal });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(1);
    first.abort();
    expect(calledOff?.aborted).toBe(false);
    second.abort();
    expect(calledOff?.aborted).toBe(true);
    expect(await Promise.all([firstLoad, secondLoad])).toEqual([
      { ok: false, aborted: true },
      { ok: false, aborted: true },
    ]);
    vi.mocked(fetchRouteForecast).mockResolvedValueOnce({ ok: true, value: [[]] });
    expect(await loadRouteForecast(along, days, { now: 1 })).toEqual({ ok: true, value: [[]] });
    expect(fetchRouteForecast).toHaveBeenCalledTimes(2);
  });

  it("never calls off a forecast a caller without a signal still waits for", async () => {
    let calledOff: AbortSignal | undefined;
    let answer = () => {};
    vi.mocked(fetchRouteForecast).mockImplementationOnce(
      (_places, _days, signal) =>
        new Promise((resolve) => {
          calledOff = signal;
          answer = () => resolve({ ok: true, value: [[]] });
        }),
    );
    const along = [{ latitude: 10, longitude: 10 }];
    const leaving = new AbortController();
    const kept = loadRouteForecast(along, days, { now: 0 });
    void loadRouteForecast(along, days, { now: 0, signal: leaving.signal });
    leaving.abort();
    expect(calledOff?.aborted).toBe(false);
    answer();
    expect(await kept).toEqual({ ok: true, value: [[]] });
  });

  describe("keeping at most ROUTES_KEPT", () => {
    // Far past every other test's forecasts, which are then stale and dropped first.
    const later = 100 * FRESH_MS;
    const routes = Array.from({ length: ROUTES_KEPT + 1 }, (_, index) => [
      { latitude: 20 + index, longitude: 20 },
    ]);

    it("drops the least recently used answered forecast to keep another", async () => {
      vi.mocked(fetchRouteForecast).mockResolvedValue({ ok: true, value: [[]] });
      const [first, second] = routes;
      for (const route of routes.slice(0, ROUTES_KEPT)) {
        await loadRouteForecast(route, days, { now: later });
      }
      await loadRouteForecast(first ?? [], days, { now: later });
      await loadRouteForecast(routes[ROUTES_KEPT] ?? [], days, { now: later });
      vi.mocked(fetchRouteForecast).mockClear();
      await loadRouteForecast(first ?? [], days, { now: later });
      expect(fetchRouteForecast).not.toHaveBeenCalled();
      await loadRouteForecast(second ?? [], days, { now: later });
      expect(fetchRouteForecast).toHaveBeenCalledTimes(1);
    });

    it("never drops a forecast still on its way", async () => {
      const answers: (() => void)[] = [];
      vi.mocked(fetchRouteForecast).mockImplementation(
        () =>
          new Promise((resolve) => {
            answers.push(() => resolve({ ok: true, value: [[]] }));
          }),
      );
      const now = later + FRESH_MS;
      const loads = routes.map((route) => loadRouteForecast(route, days, { now }));
      void loadRouteForecast(routes[0] ?? [], days, { now });
      expect(fetchRouteForecast).toHaveBeenCalledTimes(routes.length);
      for (const answer of answers) answer();
      await Promise.all(loads);
    });
  });
});
