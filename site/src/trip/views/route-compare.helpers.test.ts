import { describe, expect, it } from "vitest";
import type { Stop } from "@/trip/stops/stops";
import {
  lastForecastDate,
  routeCompareDates,
  routeCompareForecasts,
  routeCompareStart,
} from "@/trip/views/route-compare.helpers";
import { hourWeather } from "@/weather/hour-weather.fixture";

const zagreb = { id: "a", name: "Zagreb", country: "Croatia", latitude: 45.8, longitude: 16 };
const graz = { id: "b", name: "Graz", country: "Austria", latitude: 47.1, longitude: 15.4, day: 1 };
const lisbon = { id: "c", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const { day: _, ...cleared } = graz;
const now = new Date(2026, 11, 19, 10);

describe("routeCompareStart", () => {
  it("opens on the trip's own first day, and clears the days of a trip without one", () => {
    const cities = [zagreb, graz];
    expect(routeCompareStart({ cities, start: "2026-12-17" })).toMatchObject({
      date: "2026-12-17",
      cities,
    });
    expect(routeCompareStart({ cities })).toMatchObject({
      date: null,
      cities: [zagreb, cleared],
    });
  });
});

describe("routeCompareDates", () => {
  const far = { ...lisbon, day: 30 };
  it.each([
    [
      "with days, the trip's first day alone",
      { start: "2026-12-21", cities: [zagreb, graz] },
      true,
      ["2026-12-21"],
    ],
    [
      "the same day for all, the trip's days",
      { start: "2026-12-21", cities: [zagreb, graz] },
      false,
      ["2026-12-21", "2026-12-22"],
    ],
    [
      "begun yesterday, with days, yesterday alone",
      { start: "2026-12-18", cities: [zagreb, graz] },
      true,
      ["2026-12-18"],
    ],
    [
      "begun yesterday, the same day for all, from today",
      { start: "2026-12-18", cities: [zagreb, graz] },
      false,
      ["2026-12-19"],
    ],
    ["untimed, today", { cities: [zagreb, graz] }, false, ["2026-12-19"]],
  ])("%s", (_, draft, withDays, expected) => {
    const shown = withDays ? draft.cities : [zagreb, cleared];
    expect(routeCompareDates(draft, { cities: shown, choosing: false }, now)).toEqual(expected);
  });

  it("choosing days after stepping holds the trip's first day, so the pickers count from it", () => {
    const draft = { start: "2026-12-18", cities: [zagreb, graz] };
    const cities = [zagreb, cleared];
    expect(routeCompareDates(draft, { cities, choosing: true }, now)).toEqual(["2026-12-18"]);
  });

  it("stops at the forecast's end", () => {
    const dates = routeCompareDates(
      { start: "2026-12-21", cities: [zagreb, far] },
      { cities: [zagreb, lisbon], choosing: false },
      now,
    );
    expect([dates[0], dates.at(-1)]).toEqual(["2026-12-21", lastForecastDate(now)]);
  });

  it("ends the forecast on the last date that holds a period, east and west of UTC", () => {
    const at = new Date("2026-12-19T09:00:00Z");
    expect(lastForecastDate(at, "Europe/Zagreb")).toBe("2027-01-03");
    expect(lastForecastDate(at, "America/New_York")).toBe("2027-01-03");
    expect(lastForecastDate(at, "Australia/Sydney")).toBe("2027-01-04");
  });
});

describe("routeCompareForecasts", () => {
  const stop = (id: string, kind: Stop["kind"]) => ({ id, kind }) as Stop;
  const stops = [stop("a", "start"), stop("m", "mark"), stop("b", "town"), stop("a2", "end")];
  const ids = ["a", "b", "a~2"];
  const nowMs = Date.parse("2026-12-19T09:00Z");
  const hoursAt = (temperature: number) =>
    Array.from({ length: 24 }, (_, hour) =>
      hourWeather(Date.parse("2026-12-19T00:00Z") + hour * 3_600_000, { temperature }),
    );
  const source = {
    stops,
    status: "done" as const,
    hours: [hoursAt(1), hoursAt(99), [], hoursAt(3)],
    zones: ["Europe/Lisbon", undefined, undefined, undefined],
    timeZone: "UTC",
  };

  it("draws each town from its own stop, past the km marks, a place met twice on its own", () => {
    const forecasts = routeCompareForecasts(ids, source, nowMs);
    const firstTemperature = (id: string) => {
      const state = forecasts.get(id);
      return state?.status === "done"
        ? (state.value.days[0]?.periods[0]?.temperature ?? null)
        : state?.status;
    };
    expect(ids.map(firstTemperature)).toEqual([1, null, 3]);
    const graz = forecasts.get("b");
    expect(graz?.status === "done" && graz.value.days).toEqual([]);
  });

  it("waits while the forecast does, or when the towns don't match the stops, and fails with it", () => {
    const statuses = (overrides: object, towns = ids) =>
      [...routeCompareForecasts(towns, { ...source, ...overrides }, nowMs).values()].map(
        (state) => state.status,
      );
    expect(statuses({ status: "idle" })).toEqual(["loading", "loading", "loading"]);
    expect(statuses({ status: "loading" })).toEqual(["loading", "loading", "loading"]);
    expect(statuses({ status: "failed" })).toEqual(["failed", "failed", "failed"]);
    expect(statuses({}, ids.slice(0, 2))).toEqual(["loading", "loading"]);
  });
});
