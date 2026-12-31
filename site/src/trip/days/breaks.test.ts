import { describe, expect, it } from "vitest";
import {
  breakSeconds,
  DEFAULT_BREAKS,
  parseBreaks,
  strictBreaks,
  typedBreakValue,
} from "@/trip/days/breaks";

const HOUR = 3600;
const every4 = { on: true, everyHours: 4, minutes: 20 };

describe("breakSeconds", () => {
  it("takes a break each time the hours between them pass, none on arriving as one falls due", () => {
    expect(breakSeconds(3 * HOUR, every4)).toBe(0);
    expect(breakSeconds(4 * HOUR, every4)).toBe(0);
    expect(breakSeconds(4 * HOUR + 1, every4)).toBe(20 * 60);
    expect(breakSeconds(9 * HOUR, every4)).toBe(40 * 60);
    expect(breakSeconds(9 * HOUR, { ...every4, on: false })).toBe(0);
  });
});

describe("breaks as kept", () => {
  it("reads only what this version writes, else the default", () => {
    expect(parseBreaks(JSON.stringify(every4))).toEqual(every4);
    expect(parseBreaks(null)).toBe(DEFAULT_BREAKS);
    for (const bad of [
      { ...every4, everyHours: 0 },
      { ...every4, everyHours: 1.25 },
      { ...every4, minutes: 7 },
      { ...every4, minutes: 600 },
      { ...every4, on: "yes" },
      { ...every4, extra: 1 },
    ]) {
      expect(strictBreaks(bad)).toBeNull();
      expect(parseBreaks(JSON.stringify(bad))).toBe(DEFAULT_BREAKS);
    }
  });
});

describe("typedBreakValue", () => {
  it("reads a comma as a decimal point and refuses what doesn't fit the field", () => {
    expect(typedBreakValue(" 4,5 ", "everyHours")).toBe(4.5);
    expect(typedBreakValue("4.25", "everyHours")).toBeNull();
    expect(typedBreakValue("", "minutes")).toBeNull();
    expect(typedBreakValue("25", "minutes")).toBe(25);
  });
});
