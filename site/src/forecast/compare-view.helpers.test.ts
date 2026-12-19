import { describe, expect, it } from "vitest";
import { cityDayOf, compareDayOf } from "@/forecast/compare-view.helpers";

const dates = ["2026-12-19", "2026-12-20", "2026-12-21"];

describe("compareDayOf", () => {
  it("starts on the first day with only a next one", () => {
    expect(compareDayOf(dates, null)).toEqual({
      current: "2026-12-19",
      weekday: "Saturday",
      date: "Dec 19, 2026",
      previous: null,
      next: "2026-12-20",
    });
  });

  it("steps from the chosen day, and ignores a day out of range", () => {
    expect(compareDayOf(dates, "2026-12-21")).toMatchObject({
      previous: "2026-12-20",
      next: null,
    });
    expect(compareDayOf(dates, "2027-01-30").current).toBe("2026-12-19");
  });
});

describe("cityDayOf", () => {
  const day = { date: "2026-12-20", periods: [], hours: [] };

  it("finds the day, or says it is missing", () => {
    expect(cityDayOf({ status: "done", days: [day] }, "2026-12-20").day).toBe(day);
    expect(cityDayOf({ status: "done", days: [day] }, "2026-12-21").missing).toBe(true);
    expect(cityDayOf({ status: "loading" }, "2026-12-21")).toMatchObject({
      loading: true,
      missing: false,
    });
  });
});
