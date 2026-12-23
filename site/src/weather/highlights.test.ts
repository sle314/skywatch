import { describe, expect, it } from "vitest";
import { highlightsOf, highlightsParam, parseHighlights, strongWind } from "@/weather/highlights";
import type { TimedWeather } from "@/weather/types";

const hour = (
  overrides: Partial<
    Pick<TimedWeather, "code" | "temperature" | "precipitation" | "windSpeed" | "windGusts">
  >,
) => ({ code: 0, temperature: 10, precipitation: 0, windSpeed: 10, windGusts: 20, ...overrides });

describe("highlightsOf", () => {
  it("finds nothing in a clear, mild, calm hour", () => {
    expect(highlightsOf(hour({}))).toEqual([]);
  });

  it("counts drizzle, rain, showers and storms as rain", () => {
    for (const code of [51, 61, 63, 80, 82, 95, 99]) {
      expect(highlightsOf(hour({ code }))).toEqual(["rain"]);
    }
  });

  it("counts rain by the amount too, from the 0.1 mm a strip draws, but never snow's", () => {
    expect(highlightsOf(hour({ code: 3, precipitation: 0.3 }))).toEqual(["rain"]);
    expect(highlightsOf(hour({ code: 3, precipitation: 0.04 }))).toEqual([]);
    expect(highlightsOf(hour({ code: 3, precipitation: null }))).toEqual([]);
    expect(highlightsOf(hour({ code: 51, precipitation: 0 }))).toEqual(["rain"]);
    expect(highlightsOf(hour({ code: 73, precipitation: 2 }))).toEqual(["snow"]);
  });

  it("tells snow apart from rain, and frozen snow is not ice", () => {
    expect(highlightsOf(hour({ code: 71 }))).toEqual(["snow"]);
    expect(highlightsOf(hour({ code: 71, temperature: -5 }))).toEqual(["snow"]);
  });

  it("marks freezing rain as ice, and rain at 0 °C or colder", () => {
    expect(highlightsOf(hour({ code: 56 }))).toEqual(["rain", "ice"]);
    expect(highlightsOf(hour({ code: 66 }))).toEqual(["rain", "ice"]);
    expect(highlightsOf(hour({ code: 63, temperature: 0 }))).toEqual(["rain", "ice"]);
    expect(highlightsOf(hour({ code: 63, temperature: 1 }))).toEqual(["rain"]);
  });

  it("leaves dry frost without ice, but not a storm's rain at 0 °C or colder", () => {
    expect(highlightsOf(hour({ temperature: -8 }))).toEqual([]);
    expect(highlightsOf(hour({ code: 95, temperature: -1 }))).toEqual(["rain", "ice"]);
  });

  it("marks wind by gusts or the sustained speed over 50 km/h", () => {
    expect(highlightsOf(hour({ windGusts: 50 }))).toEqual([]);
    expect(highlightsOf(hour({ windGusts: 51 }))).toEqual(["wind"]);
    expect(highlightsOf(hour({ windGusts: null, windSpeed: 51 }))).toEqual(["wind"]);
    expect(highlightsOf(hour({ windGusts: null, windSpeed: 50 }))).toEqual([]);
    // Gusts forecast below a strong sustained wind don't hide it.
    expect(highlightsOf(hour({ windGusts: 48, windSpeed: 55 }))).toEqual(["wind"]);
  });

  it("marks fog by its codes, and rime fog as ice too", () => {
    expect(highlightsOf(hour({ code: 45 }))).toEqual(["fog"]);
    expect(highlightsOf(hour({ code: 48 }))).toEqual(["ice", "fog"]);
  });

  it("marks heat from 30 °C", () => {
    expect(highlightsOf(hour({ temperature: 29 }))).toEqual([]);
    expect(highlightsOf(hour({ temperature: 30 }))).toEqual(["heat"]);
  });

  it("answers several in their set order", () => {
    expect(highlightsOf(hour({ code: 67, temperature: -2, windGusts: 70 }))).toEqual([
      "rain",
      "ice",
      "wind",
    ]);
    expect(highlightsOf(hour({ code: 45, temperature: 31, windGusts: 60 }))).toEqual([
      "wind",
      "fog",
      "heat",
    ]);
  });
});

describe("strongWind", () => {
  it("names the measure that was strong and its speed", () => {
    expect(strongWind({ windSpeed: 30, windGusts: 65 })).toEqual({ measure: "gusts", speed: 65 });
    expect(strongWind({ windSpeed: 55, windGusts: null })).toEqual({
      measure: "sustained",
      speed: 55,
    });
    expect(strongWind({ windSpeed: 55, windGusts: 48 })).toEqual({
      measure: "sustained",
      speed: 55,
    });
  });

  it("names the gusts when both they and the sustained speed are strong", () => {
    expect(strongWind({ windSpeed: 55, windGusts: 70 })).toEqual({ measure: "gusts", speed: 70 });
  });

  it("answers null for wind that isn't strong", () => {
    expect(strongWind({ windSpeed: 40, windGusts: 50 })).toBeNull();
    expect(strongWind({ windSpeed: 20, windGusts: null })).toBeNull();
  });
});

describe("parseHighlights", () => {
  it("reads a comma list in the set order, dropping unknown, repeated and blank names", () => {
    expect(parseHighlights("fog,rain")).toEqual(["rain", "fog"]);
    expect(parseHighlights("rain,hail,rain,,snow")).toEqual(["rain", "snow"]);
    expect(parseHighlights("")).toEqual([]);
    expect(parseHighlights(null)).toEqual([]);
  });

  it("reads back what highlightsParam writes", () => {
    expect(highlightsParam(["heat", "rain", "wind"])).toBe("rain,wind,heat");
    expect(parseHighlights(highlightsParam(["ice", "snow"]))).toEqual(["snow", "ice"]);
    expect(highlightsParam([])).toBe("");
  });
});
