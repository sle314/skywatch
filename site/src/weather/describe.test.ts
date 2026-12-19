import { describe, expect, it } from "vitest";
import { conditionText, periodName } from "@/weather/describe";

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
