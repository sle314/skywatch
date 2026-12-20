import { describe, expect, it } from "vitest";
import { listStamp } from "@/cities/working-trip";
import {
  askedDate,
  compareOpening,
  dateHref,
  dateToKeep,
  daysToReach,
  leastDays,
  listOpening,
  selectedCity,
  workspaceHeading,
} from "@/forecast/forecast-workspace.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

describe("selectedCity", () => {
  it("prefers the chosen city, else the first, else none", () => {
    expect(selectedCity([lisbon, oslo], "b")).toBe(oslo);
    expect(selectedCity([lisbon, oslo], "gone")).toBe(lisbon);
    expect(selectedCity([], null)).toBeNull();
  });
});

describe("workspaceHeading", () => {
  it("counts cities when comparing", () => {
    expect(workspaceHeading("compare", [lisbon, oslo], lisbon, t)).toEqual({
      title: "forecast.compareTitle",
      subtitle: "forecast.compareSubtitle 2",
    });
  });

  it("names the city shown alone, or asks for one", () => {
    expect(workspaceHeading("city", [lisbon], lisbon, t).subtitle).toBe(
      "forecast.citySubtitle 38.7000, -9.1000|Portugal",
    );
    expect(workspaceHeading("city", [], null, t).title).toBe("forecast.noCityTitle");
  });
});

describe("daysToReach", () => {
  const dates = ["2026-12-19", "2026-12-20", "2026-12-21"];

  it("needs as many days as reach the date, none for a date outside them", () => {
    expect(daysToReach(dates, "2026-12-21")).toBe(3);
    expect(daysToReach(dates, "2026-12-19")).toBe(1);
    expect(daysToReach(dates, "2027-01-30")).toBe(0);
    expect(daysToReach(dates, null)).toBe(0);
  });
});

describe("leastDays", () => {
  const today = new Date(2026, 11, 19, 9);
  const trip = { cities: [{ ...oslo, day: 1 }], start: "2026-12-25" };

  it("reaches the date asked for, in either view", () => {
    expect(leastDays("compare", today, { cities: [] }, "2026-12-21")).toBe(3);
    expect(leastDays("city", today, { cities: [] }, "2026-12-21")).toBe(3);
    expect(leastDays("compare", today, { cities: [] }, "2027-02-01")).toBe(0);
    expect(leastDays("compare", today, { cities: [] }, null)).toBe(0);
  });

  it("keeps the comparison reaching the trip's first day too", () => {
    expect(leastDays("compare", today, trip, "2026-12-21")).toBe(7);
    expect(leastDays("compare", today, { ...trip, start: "2026-12-01" }, null)).toBe(0);
    expect(leastDays("city", today, trip, null)).toBe(0);
  });

  it("reaches a far date asked for again, whatever Days was lowered to", () => {
    // Open in Compare on Dec 31, Days lowered to 3, the same route opened again on Dec 31.
    expect(leastDays("compare", today, { cities: [oslo] }, "2026-12-31")).toBe(13);
  });
});

describe("listOpening", () => {
  const today = new Date(2026, 11, 19, 9);
  const list = {
    id: "l",
    name: "Trip",
    cities: [lisbon, { ...oslo, day: 2 }],
    start: "2026-12-25",
  };

  it("opens a list as its trip, on its first day only in the comparison", () => {
    expect(listOpening("compare", list, today)).toEqual({
      trip: { cities: list.cities, start: "2026-12-25" },
      date: "2026-12-25",
    });
    expect(listOpening("city", list, today).date).toBeNull();
    expect(listOpening("compare", { ...list, start: undefined }, today).date).toBeNull();
  });

  it("moves a past first day to today, for the trip and the day shown alike", () => {
    const opened = listOpening("compare", { ...list, start: "2026-12-01" }, today);
    expect(opened.trip.start).toBe("2026-12-19");
    expect(opened.date).toBe("2026-12-19");
  });

  it("shows the first day of a list without days, which keeps none as its trip's", () => {
    // A route saved from a departure whose places are all reached on the day it leaves.
    const opened = listOpening("compare", { ...list, cities: [lisbon, oslo] }, today);
    expect(opened.trip).toEqual({ cities: [lisbon, oslo] });
    expect(opened.date).toBe("2026-12-25");
  });
});

describe("compareOpening", () => {
  const today = new Date(2026, 11, 19, 9);
  const list = {
    id: "l",
    name: "Trip",
    cities: [lisbon, { ...oslo, day: 2 }],
    start: "2026-12-01",
  };

  it("opens a list in the comparison on its first day, moved within the forecast", () => {
    const opened = compareOpening(list, today);
    expect(opened).toEqual({
      trip: {
        cities: list.cities,
        start: "2026-12-19",
        list: { id: "l", stamp: listStamp(list) },
      },
      href: "/?date=2026-12-19",
    });
    // A copy: changing the trip never changes the list.
    expect(opened.trip.cities[1]).not.toBe(list.cities[1]);
  });

  it("opens a list without a first day on the comparison's own day", () => {
    expect(compareOpening({ ...list, start: undefined }, today).href).toBe("/");
  });
});

describe("askedDate", () => {
  const trip = { cities: [], start: "2026-12-25" };

  it("falls back to the trip's first day in the comparison only", () => {
    expect(askedDate("compare", "2026-12-20", trip)).toBe("2026-12-20");
    expect(askedDate("compare", null, trip)).toBe("2026-12-25");
    expect(askedDate("city", null, trip)).toBeNull();
    expect(askedDate("compare", null, { cities: [] })).toBeNull();
  });
});

describe("dateToKeep", () => {
  const trip = { cities: [lisbon, { ...oslo, day: 1 }], start: "2026-12-25" };
  const cleared = { cities: [lisbon, oslo] };

  it("keeps the comparison on its day when a change drops the first day it was showing", () => {
    expect(dateToKeep("compare", null, trip, cleared, "2026-12-25")).toBe("2026-12-25");
  });

  it("leaves the address when it names the day, the day stays, or the view shows no trip day", () => {
    expect(dateToKeep("compare", "2026-12-21", trip, cleared, "2026-12-21")).toBeNull();
    expect(dateToKeep("compare", null, trip, trip, "2026-12-25")).toBeNull();
    expect(dateToKeep("compare", null, cleared, cleared, "2026-12-19")).toBeNull();
    expect(dateToKeep("city", null, trip, cleared, "2026-12-19")).toBeNull();
  });
});

describe("dateHref", () => {
  it("opens the page on the date, or as it is without one", () => {
    expect(dateHref("/", "2026-12-20")).toBe("/?date=2026-12-20");
    expect(dateHref("/city", null)).toBe("/city");
  });
});
