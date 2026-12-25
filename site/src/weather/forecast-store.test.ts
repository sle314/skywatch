import { afterEach, describe, expect, it, vi } from "vitest";
import { loadForecast } from "@/weather/forecast-store";
import { FRESH_MS } from "@/weather/shared-request";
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
