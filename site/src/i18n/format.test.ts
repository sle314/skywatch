import { describe, expect, it } from "vitest";
import {
  daysFrom,
  hourOfDay,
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
