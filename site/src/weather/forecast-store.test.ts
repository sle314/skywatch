import { afterEach, describe, expect, it, vi } from "vitest";
import { FRESH_MS, loadForecast, loadRouteForecast } from "@/weather/forecast-store";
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
    const [first, second] = await Promise.all([loadForecast(place, 0), loadForecast(place, 1)]);
    expect(first.ok && second.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadForecast(place, FRESH_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks for the places asked at the same time in one request", async () => {
    const fetch = vi.fn(async (url: string) => {
      const count = (new URL(url).searchParams.get("latitude") ?? "").split(",").length;
      return Response.json(Array.from({ length: count }, () => lisbon));
    });
    vi.stubGlobal("fetch", fetch);
    const places = [3, 4, 5].map((latitude) => ({ latitude, longitude: 1 }));
    const forecasts = await Promise.all(places.map((place) => loadForecast(place, 0)));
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
    await Promise.all(near.map((place) => loadForecast(place, 0)));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("forgets a failure, so a retry asks again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 2, longitude: 2 };
    expect(await loadForecast(place, 0)).toEqual({ ok: false, aborted: false });
    await loadForecast(place, 1);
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
});
