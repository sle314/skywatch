import { describe, expect, it } from "vitest";
import {
  forecastUrl,
  MAX_FORECAST_DAYS,
  PERIOD_HOURS,
  parseCitySearch,
  parseForecast,
  searchUrl,
} from "@/weather/open-meteo.helpers";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };
import search from "../../e2e/fixtures/search-lisbon.json" with { type: "json" };

const hourly = (time: string[], temperature: (number | null)[]) => ({
  hourly: {
    time,
    temperature_2m: temperature,
    weathercode: time.map(() => 61),
    visibility: time.map(() => 12_400),
    precipitation: time.map(() => 0.4),
  },
});

describe("forecastUrl", () => {
  it("asks for the whole forecast in the place's own time zone", () => {
    const url = new URL(forecastUrl({ latitude: 38.7, longitude: -9.1 }));
    expect(url.origin).toBe("https://api.open-meteo.com");
    expect(url.searchParams.get("forecast_days")).toBe(String(MAX_FORECAST_DAYS));
    expect(url.searchParams.get("timezone")).toBe("auto");
    expect(url.searchParams.get("hourly")).toContain("temperature_2m");
  });

  it("escapes search text", () => {
    expect(new URL(searchUrl("São Paulo & co")).searchParams.get("name")).toBe("São Paulo & co");
  });
});

describe("parseForecast", () => {
  it("groups hours into days with the five periods picked out", () => {
    const days = parseForecast(lisbon);
    expect(days).toHaveLength(4);
    expect(days?.[0]?.date).toBe("2026-12-19");
    expect(days?.[0]?.hours).toHaveLength(24);
    expect(days?.[0]?.periods.map((period) => period.hour)).toEqual([...PERIOD_HOURS]);
  });

  it("rounds readings and turns visibility into kilometres", () => {
    const [day] = parseForecast(hourly(["2026-12-19T06:00"], [4.6])) ?? [];
    expect(day?.hours[0]).toMatchObject({
      hour: 6,
      temperature: 5,
      code: 61,
      visibility: 12,
      precipitation: 0.4,
      humidity: 0,
    });
  });

  it("reads the hour from the text, whatever the viewer's time zone", () => {
    const [day] = parseForecast(hourly(["2026-12-19T23:00"], [1])) ?? [];
    expect(day?.hours[0]?.hour).toBe(23);
  });

  it("leaves out hours with no temperature", () => {
    const days = parseForecast(hourly(["2026-12-19T06:00", "2026-12-19T10:00"], [3, null]));
    expect(days?.[0]?.hours.map((hour) => hour.hour)).toEqual([6]);
  });

  it("rejects what is not a forecast", () => {
    expect(parseForecast(null)).toBeNull();
    expect(parseForecast({ error: true, reason: "Bad" })).toBeNull();
  });
});

describe("parseCitySearch", () => {
  it("lists places with their coordinates as id", () => {
    expect(parseCitySearch(search)[0]).toEqual({
      id: "38.71667--9.13333",
      name: "Lisbon",
      country: "Portugal",
      latitude: 38.71667,
      longitude: -9.13333,
    });
  });

  it("skips malformed results and copes with none", () => {
    expect(parseCitySearch({ results: [{ name: "No place" }] })).toEqual([]);
    expect(parseCitySearch({ generationtime_ms: 1 })).toEqual([]);
  });
});
