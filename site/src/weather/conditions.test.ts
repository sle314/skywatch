import { describe, expect, it } from "vitest";
import {
  compassPoint,
  conditionKind,
  conditionName,
  precipitationLevel,
  temperatureBand,
  uvLevel,
  weatherTags,
} from "@/weather/conditions";

describe("conditions", () => {
  it("names known codes and not unknown ones", () => {
    expect(conditionName(0)).toBe("clear");
    expect(conditionName(99)).toBe("thunderstormHeavyHail");
    expect(conditionName(42)).toBeNull();
  });

  it("sorts codes into kinds", () => {
    expect(conditionKind(73)).toBe("snow");
    expect(conditionKind(96)).toBe("storm");
    expect(conditionKind(65)).toBe("heavyRain");
    expect(conditionKind(80)).toBe("rain");
    expect(conditionKind(51)).toBe("drizzle");
    expect(conditionKind(45)).toBe("fog");
    expect(conditionKind(3)).toBe("overcast");
    expect(conditionKind(2)).toBe("partlyCloudy");
    expect(conditionKind(1)).toBe("mainlyClear");
    expect(conditionKind(0)).toBe("clear");
  });

  it("tags a day's snow, rain and storms", () => {
    expect(weatherTags([0, 61, 95])).toEqual({ snow: false, rain: true, storm: true });
    expect(weatherTags([71, 2])).toEqual({ snow: true, rain: false, storm: false });
  });
});

describe("levels", () => {
  it("bands temperatures from coldest to hottest", () => {
    expect(temperatureBand(-20)).toBe(0);
    expect(temperatureBand(-10)).toBe(0);
    expect(temperatureBand(0)).toBe(1);
    expect(temperatureBand(18)).toBe(5);
    expect(temperatureBand(35)).toBe(8);
    expect(temperatureBand(36)).toBe(9);
  });

  it("grades rain chances and UV", () => {
    expect(precipitationLevel(10)).toBe("none");
    expect(precipitationLevel(20)).toBe("low");
    expect(precipitationLevel(40)).toBe("medium");
    expect(precipitationLevel(70)).toBe("high");
    expect(uvLevel(2.9)).toBe("low");
    expect(uvLevel(3)).toBe("moderate");
    expect(uvLevel(6)).toBe("high");
  });

  it("names compass points, wrapping round", () => {
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(350)).toBe("N");
    expect(compassPoint(90)).toBe("E");
    expect(compassPoint(202.5)).toBe("SSW");
    expect(compassPoint(-90)).toBe("W");
  });
});
