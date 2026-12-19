import { describe, expect, it } from "vitest";
import {
  clockTime,
  countryName,
  daysFrom,
  hourOfDay,
  instantDate,
  instantDay,
  localDay,
  longDay,
  mediumDay,
  shortDate,
  shortWeekday,
  weekday,
} from "@/i18n/format";

describe("calendar days", () => {
  it("shows a day the same in every time zone", () => {
    expect(weekday("2026-12-19")).toBe("Saturday");
    expect(shortWeekday("2026-12-19")).toBe("Sat");
    expect(shortDate("2026-12-19")).toBe("Dec 19");
    expect(mediumDay("2026-12-19")).toBe("Dec 19, 2026");
    expect(longDay("2026-12-19")).toBe("December 19, 2026");
  });

  it("pads hours", () => {
    expect(hourOfDay(6)).toBe("06:00");
    expect(hourOfDay(22)).toBe("22:00");
  });

  it("counts days on from a local moment, across a month end", () => {
    const moment = new Date(2026, 11, 30, 23, 30);
    expect(localDay(moment)).toBe("2026-12-30");
    expect(daysFrom(moment, 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
});

describe("instants", () => {
  const instant = Date.parse("2026-12-19T23:30:00Z");

  it("shows an instant's time and day in a given zone", () => {
    expect(clockTime(instant, "UTC")).toBe("23:30");
    expect(clockTime(instant, "Europe/Zagreb")).toBe("00:30");
    expect(instantDay(instant, "UTC")).toBe("Sat, Dec 19");
    expect(instantDay(instant, "Europe/Zagreb")).toBe("Sun, Dec 20");
    expect(instantDate(instant, "Europe/Zagreb")).toBe("2026-12-20");
  });
});

describe("countryName", () => {
  it("names a country from its code, or keeps the code, empty when unknown", () => {
    expect(countryName("HR")).toBe("Croatia");
    expect(countryName("not a code")).toBe("not a code");
    expect(countryName("")).toBe("");
  });
});
