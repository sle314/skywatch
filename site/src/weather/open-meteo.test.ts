import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRouteForecast } from "@/weather/open-meteo";
import { ROUTE_BATCH } from "@/weather/open-meteo.helpers";

const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };

/** Answers each place asked about with one hour whose temperature is the place's latitude. */
const fakeOpenMeteo = () =>
  vi.fn(async (url: string) => {
    const latitudes = (new URL(url).searchParams.get("latitude") ?? "").split(",").map(Number);
    return Response.json(
      latitudes.map((latitude) => ({
        hourly: { time: [days.from / 1000], temperature_2m: [latitude], weather_code: [0] },
      })),
    );
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchRouteForecast", () => {
  const places = Array.from({ length: ROUTE_BATCH * 2 + 5 }, (_, index) => ({
    latitude: index % 90,
    longitude: 15,
  }));

  it("asks a batch of places at a time and joins the answers in order", async () => {
    const fetch = fakeOpenMeteo();
    vi.stubGlobal("fetch", fetch);
    const result = await fetchRouteForecast(places, days);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(result.ok && result.value.map((hours) => hours[0]?.temperature)).toEqual(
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
