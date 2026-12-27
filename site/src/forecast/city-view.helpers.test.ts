import { describe, expect, it } from "vitest";
import { cityViewView } from "@/forecast/city-view.helpers";
import type { DayForecast } from "@/weather/types";

const t = (key: string, values?: Record<string, string | number>) => `${key} ${values?.day}`;
const day = (date: string): DayForecast => ({ date, periods: [], hours: [] });
const done = {
  status: "done" as const,
  value: { utcOffsetSeconds: 0, timeZone: null, days: [day("2026-12-19"), day("2026-12-20")] },
};

describe("cityViewView", () => {
  it("shows as many days as asked for, as cards", () => {
    const view = cityViewView(done, 1, null, t);
    expect(view.cards?.map((card) => card.day.date)).toEqual(["2026-12-19"]);
    expect(view.cards?.[0]?.label).toBe("forecast.openDay Dec 19, 2026");
    expect(view.detail).toBeNull();
  });

  it("opens the chosen day, and falls back to the cards for a day not shown", () => {
    expect(cityViewView(done, 2, "2026-12-20", t).detail?.date).toBe("2026-12-20");
    expect(cityViewView(done, 1, "2026-12-20", t).cards).toHaveLength(1);
  });

  it("hands each card and the open day their own marks", () => {
    const label = (key: string, values?: Record<string, string | number>) =>
      `${key} ${values?.day}${values?.marks ? ` | ${values.marks}` : ""}`;
    const marks = [
      {
        date: "2026-12-20",
        hour: 10,
        label: "Arrive 09:40 (10:40 your time)",
        tag: "Arrive 10:40",
      },
      { date: "2026-12-20", hour: 18, label: "Leave 17:00 (18:00 your time)", tag: "Leave 18:00" },
    ];
    const cards = cityViewView(done, 2, null, label, marks).cards;
    expect(cards?.map((card) => card.marks)).toEqual([[], ["Arrive 10:40", "Leave 18:00"]]);
    expect(cards?.map((card) => card.label)).toEqual([
      "forecast.openDay Dec 19, 2026",
      "forecast.openDayMarked Dec 20, 2026 | Arrive 09:40 (10:40 your time), Leave 17:00 (18:00 your time)",
    ]);
    expect(cityViewView(done, 2, "2026-12-20", label, marks).detailMarks).toEqual(marks);
    expect(cityViewView(done, 2, "2026-12-19", label, marks).detailMarks).toEqual([]);
  });

  it("marks nothing by default", () => {
    const view = cityViewView(done, 2, null, t);
    expect(view.cards?.every((card) => card.marks.length === 0)).toBe(true);
    expect(view.detailMarks).toEqual([]);
  });

  it("caps the loading placeholders and flags failure and emptiness", () => {
    expect(cityViewView({ status: "loading" }, 10, null, t).placeholders).toHaveLength(6);
    expect(cityViewView({ status: "failed", error: "unavailable" }, 10, null, t).failed).toBe(true);
    expect(
      cityViewView(
        { status: "done", value: { utcOffsetSeconds: 0, timeZone: null, days: [] } },
        10,
        null,
        t,
      ).empty,
    ).toBe(true);
  });
});
