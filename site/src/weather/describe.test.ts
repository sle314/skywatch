import { describe, expect, it } from "vitest";
import { chanceMark, conditionText, periodName, temperatureMark } from "@/weather/describe";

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
  });

  it("pairs a chance of rain's text with its level", () => {
    expect(chanceMark(75, t)).toEqual({ text: "day.percent:75", level: "high" });
    expect(chanceMark(5, t)).toEqual({ text: "day.percent:5", level: "none" });
  });
});
