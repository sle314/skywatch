import { describe, expect, it } from "vitest";
import { cityDayView, compareViewView } from "@/forecast/compare-view.helpers";

const dates = ["2026-12-19", "2026-12-20", "2026-12-21"];

describe("compareViewView", () => {
  it("starts on the first day with only a next one", () => {
    expect(compareViewView(dates, null)).toEqual({
      current: "2026-12-19",
      weekday: "Saturday",
      date: "Dec 19, 2026",
      previous: null,
      next: "2026-12-20",
    });
  });

  it("steps from the chosen day, and ignores a day out of range", () => {
    expect(compareViewView(dates, "2026-12-21")).toMatchObject({
      previous: "2026-12-20",
      next: null,
    });
    expect(compareViewView(dates, "2027-01-30").current).toBe("2026-12-19");
  });

  it("moves on to the new today once the chosen day has passed", () => {
    expect(compareViewView(["2026-12-20", "2026-12-21"], "2026-12-19").current).toBe("2026-12-20");
  });
});

describe("cityDayView", () => {
  const day = { date: "2026-12-20", periods: [], hours: [] };

  it("finds the day, or says it is missing", () => {
    expect(cityDayView({ status: "done", value: [day] }, "2026-12-20").day).toBe(day);
    expect(cityDayView({ status: "done", value: [day] }, "2026-12-21").missing).toBe(true);
    expect(cityDayView({ status: "loading" }, "2026-12-21")).toMatchObject({
      loading: true,
      missing: false,
    });
  });
});
