import { describe, expect, it } from "vitest";
import {
  chanceMark,
  conditionText,
  knownChanceMark,
  periodName,
  rainAmount,
  rainText,
  temperatureMark,
  temperatureRange,
} from "@/weather/describe";

describe("periodName", () => {
  it("names the five key hours", () => {
    expect([6, 10, 14, 18, 22].map(periodName)).toEqual([
      "morning",
      "midday",
      "afternoon",
      "evening",
      "night",
    ]);
  });
});

describe("conditionText", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    values ? `${key}:${values.code}` : key;

  it("names known codes and shows unknown ones by number", () => {
    expect(conditionText(3, t)).toBe("conditions.overcast");
    expect(conditionText(42, t)).toBe("conditions.unknown:42");
  });
});

describe("marks", () => {
  const t = (key: string, values?: Record<string, string | number>) => `${key}:${values?.value}`;

  it("pairs a temperature's text with its colour band", () => {
    expect(temperatureMark(-12, t)).toEqual({ text: "day.degrees:-12", band: 0 });
    expect(temperatureMark(36, t)).toEqual({ text: "day.degrees:36", band: 9 });
    expect(temperatureRange([4, -2, 9], t)).toEqual({
      min: { text: "day.degrees:-2", band: 1 },
      max: { text: "day.degrees:9", band: 3 },
    });
  });

  it("pairs a chance of rain's text with its level", () => {
    expect(chanceMark(75, t)).toEqual({ text: "day.percent:75", level: "high" });
    expect(chanceMark(5, t)).toEqual({ text: "day.percent:5", level: "none" });
  });

  it("shows an unknown chance of rain as unknown, not 0%", () => {
    const named = (key: string) => key;
    expect(knownChanceMark(null, named)).toEqual({ text: "day.chanceUnknown", level: "none" });
    expect(knownChanceMark(0, t)).toEqual({ text: "day.percent:0", level: "none" });
    expect(knownChanceMark(75, t)).toEqual(chanceMark(75, t));
  });
});

describe("rain", () => {
  it("rounds to a tenth of a millimetre without a trailing zero", () => {
    expect([0, 0.04, 0.44, 12].map(rainAmount)).toEqual([0, 0, 0.4, 12]);
    expect(rainText(0.36, (key, values) => `${key}:${values?.value}`)).toBe("day.millimetres:0.4");
  });
});
