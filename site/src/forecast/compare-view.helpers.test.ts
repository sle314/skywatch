import { describe, expect, it } from "vitest";
import {
  cityDayView,
  compareOpening,
  compareViewView,
  dayOptions,
  daysShown,
} from "@/forecast/compare-view.helpers";

const dates = ["2026-12-19", "2026-12-20", "2026-12-21"];

describe("compareViewView", () => {
  it("starts on the first day with only a next one", () => {
    expect(compareViewView(dates, null)).toEqual({
      current: "2026-12-19",
      weekday: "Saturday",
      shortWeekday: "Sat",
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

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;

describe("dayOptions", () => {
  it("offers days on to a later one asked for, capped at the last a list holds", () => {
    expect(dayOptions("2026-12-19", 0, t, { through: 20 })).toHaveLength(21);
    expect(dayOptions("2026-12-19", 0, t, { through: 150 })).toHaveLength(100);
    expect(dayOptions("2026-12-19", 40, t, { through: 20 }).at(-1)?.value).toBe("40");
  });

  it("names days without dates when the trip has no first day", () => {
    expect(dayOptions(null, 0, t)[2]).toEqual({
      value: "2",
      label: 'forecast.dayNumber {"number":3}',
    });
  });

  it("offers the forecast's 16 days, dated from the stepper's day", () => {
    const options = dayOptions("2026-12-19", 0, t);
    expect(options).toHaveLength(16);
    expect(options[2]).toEqual({
      value: "2",
      label: 'forecast.dayLabel {"number":3,"date":"Mon, Dec 21"}',
    });
  });

  it("adds a place's own day when it lies past them", () => {
    const options = dayOptions("2026-12-19", 20, t);
    expect(options).toHaveLength(17);
    expect(options.at(-1)?.value).toBe("20");
  });
});

describe("daysShown", () => {
  it("shows days once any place has one, or when asked", () => {
    const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };
    expect(daysShown([city], false)).toBe(false);
    expect(daysShown([city], true)).toBe(true);
    expect(daysShown([{ ...city, day: 1 }], false)).toBe(true);
  });
});

describe("cityDayView", () => {
  const day = { date: "2026-12-20", periods: [], hours: [] };
  const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };
  const done = {
    status: "done" as const,
    value: { utcOffsetSeconds: 0, timeZone: null, days: [day] },
  };

  it("names the day's card and the name's button after the place", () => {
    expect(cityDayView(done, city, "2026-12-20", false, t)).toMatchObject({
      openLabel: 'forecast.openCityDay {"city":"A","day":"Dec 20, 2026"}',
      townLabel: 'town.forecastFor {"place":"A"}',
      fullName: "A",
    });
    expect(cityDayView(done, city, "2026-12-21", false, t).openLabel).toBe("");
    expect(cityDayView(done, { ...city, country: "B" }, "2026-12-20", false, t).fullName).toBe(
      'forecast.placeInFull {"name":"A","country":"B"}',
    );
  });

  it("finds the day, or says it is missing", () => {
    expect(cityDayView(done, city, "2026-12-20", false, t).day).toBe(day);
    const later = { date: "2026-12-22", periods: [], hours: [] };
    const gap = { status: "done" as const, value: { ...done.value, days: [day, later] } };
    expect(cityDayView(gap, city, "2026-12-21", false, t)).toMatchObject({
      missing: true,
      beyond: null,
    });
    expect(cityDayView({ status: "loading" }, city, "2026-12-21", false, t)).toMatchObject({
      loading: true,
      missing: false,
      beyond: null,
    });
  });

  it("shows the place's own today for a day already over there, saying so", () => {
    const view = cityDayView(done, city, "2026-12-19", false, t);
    expect(view.day).toBe(day);
    expect(view.heading).toBe('forecast.todayThere {"date":"Sun, Dec 20"}');
  });

  it("shows the place's own day, counted from the stepper's", () => {
    const view = cityDayView(done, { ...city, day: 1 }, "2026-12-19", true, t);
    expect(view.day).toBe(day);
    expect(view.heading).toBe('forecast.dayLabel {"number":2,"date":"Sun, Dec 20"}');
    expect(view.visitDay).toBe("1");
    expect(view.options).toHaveLength(16);
  });

  it("says a day past what the place's forecast holds has no forecast yet", () => {
    const view = cityDayView(done, { ...city, day: 2 }, "2026-12-19", true, t);
    expect(view).toMatchObject({ day: null, missing: false });
    expect(view.beyond).toBe('forecast.dayBeyond {"date":"Mon, Dec 21"}');
  });

  it("tells a route's town off the trip's days from one past the forecast or already passed", () => {
    const route = { lastDay: 1, today: "2026-12-20", lastDate: "2027-01-03" };
    const off = cityDayView(done, city, "2026-12-21", false, t, route);
    expect(off).toMatchObject({ outside: "forecast.outsideTrip", missing: false, beyond: null });
    expect(off.retryable).toBe(false);
    const none = { status: "done" as const, value: { days: [] } };
    expect(cityDayView(none, city, "2027-01-04", false, t, route)).toMatchObject({
      beyond: 'forecast.dayBeyond {"date":"Mon, Jan 4"}',
      outside: null,
    });
    expect(cityDayView(none, city, "2026-12-21", false, t, route)).toMatchObject({
      missing: true,
      outside: null,
      beyond: null,
    });
    expect(cityDayView(done, city, "2026-12-20", true, t, route).options).toHaveLength(2);
    expect(cityDayView(done, city, "2026-12-19", false, t, route)).toMatchObject({
      day: null,
      missing: true,
      outside: null,
      heading: null,
    });
  });

  it("leaves out the day's heading and pickers when days aren't shown", () => {
    expect(cityDayView(done, city, "2026-12-20", false, t)).toMatchObject({
      heading: null,
      options: [],
    });
  });
});

describe("compareOpening", () => {
  const city = { id: "a", name: "A", country: "Portugal", latitude: 1, longitude: 2, day: 3 };

  it("opens a compared place on one day, with no trip", () => {
    expect(compareOpening(city, { date: "2026-12-20", reach: "2026-12-20" }, null)).toEqual({
      place: { id: "a", name: "A", country: "Portugal", latitude: 1, longitude: 2 },
      km: null,
      kmMark: false,
      timed: null,
      marks: [],
      date: "2026-12-20",
      reach: "2026-12-20",
      opener: null,
    });
  });

  it("opens on the days, reaching the day compared", () => {
    expect(compareOpening(city, { date: null, reach: "2027-01-01" }, null)).toMatchObject({
      date: null,
      reach: "2027-01-01",
    });
  });
});
