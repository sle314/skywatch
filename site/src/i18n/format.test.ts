import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clockTime,
  countryName,
  daysFrom,
  hourOfDay,
  instantDate,
  instantDay,
  instantTime,
  laterDate,
  localDay,
  longDay,
  mediumDay,
  offsetLabel,
  sentenceCase,
  shortDate,
  shortWeekday,
  weekday,
  zoneOffsetSeconds,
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

  it("writes a year before 1000 with four digits", () => {
    const early = new Date(2026, 11, 20);
    early.setFullYear(2, 11, 20);
    expect(localDay(early)).toBe("0002-12-20");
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

  it("gives an instant's time of day as HH:MM data", () => {
    expect(instantTime(instant, "UTC")).toBe("23:30");
    expect(instantTime(instant, "Europe/Zagreb")).toBe("00:30");
    expect(instantTime(Date.parse("2026-12-20T09:05:00Z"), "UTC")).toBe("09:05");
  });
});

describe("countryName", () => {
  it("names a country from its code, or keeps the code, empty when unknown", () => {
    expect(countryName("HR")).toBe("Croatia");
    expect(countryName("not a code")).toBe("not a code");
    expect(countryName("")).toBe("");
  });
});

describe("laterDate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("counts calendar days, across months and years", () => {
    expect(laterDate("2026-12-19", 0)).toBe("2026-12-19");
    expect(laterDate("2026-12-19", 2)).toBe("2026-12-21");
    expect(laterDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(laterDate("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("moves on a whole day across the night the clocks go back", () => {
    // Zagreb's clocks go back at 03:00 on 31 Oct 2027: local midnight plus 24 hours is 23:00
    // the same day.
    vi.stubEnv("TZ", "Europe/Zagreb");
    expect(laterDate("2027-10-31", 1)).toBe("2027-11-01");
  });
});

describe("sentenceCase", () => {
  it("upper-cases the first letter only", () => {
    expect(sentenceCase("rain and strong wind (gusts 65 km/h)")).toBe(
      "Rain and strong wind (gusts 65 km/h)",
    );
    expect(sentenceCase("fog")).toBe("Fog");
    expect(sentenceCase("")).toBe("");
  });
});

describe("offsetLabel", () => {
  it("writes an offset as a clock reads it", () => {
    expect(offsetLabel(0)).toBe("UTC");
    expect(offsetLabel(3600)).toBe("UTC+01:00");
    expect(offsetLabel(19800)).toBe("UTC+05:30");
    expect(offsetLabel(20700)).toBe("UTC+05:45");
    expect(offsetLabel(-18000)).toBe("UTC\u221205:00");
  });
});

describe("zoneOffsetSeconds", () => {
  it("reads a zone's offset at an instant, a daylight saving change included", () => {
    expect(zoneOffsetSeconds(Date.UTC(2027, 2, 27, 12), "Europe/Berlin")).toBe(3600);
    expect(zoneOffsetSeconds(Date.UTC(2027, 2, 29, 12), "Europe/Berlin")).toBe(7200);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "Asia/Kolkata")).toBe(19800);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "America/New_York")).toBe(-18000);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "UTC")).toBe(0);
  });
});
