import { describe, expect, it } from "vitest";
import {
  askedDate,
  dateOnLoad,
  dateToKeep,
  daysToReach,
  leastDays,
  raisedDays,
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

describe("raisedDays", () => {
  const today = new Date(2026, 11, 19, 9);

  it("raises the setting to reach a date, never lowers it", () => {
    expect(raisedDays(3, today, "2026-12-25")).toBe(7);
    expect(raisedDays(10, today, "2026-12-25")).toBe(10);
    expect(raisedDays(3, today, "2027-02-01")).toBe(3);
    expect(raisedDays(3, today, null)).toBe(3);
  });
});

describe("leastDays", () => {
  const today = new Date(2026, 11, 19, 9);
  const trip = { cities: [{ ...oslo, day: 1 }], start: "2026-12-25" };

  it("keeps the comparison reaching the trip's first day", () => {
    expect(leastDays("compare", today, trip)).toBe(7);
    expect(leastDays("compare", today, { cities: [oslo] })).toBe(0);
    expect(leastDays("compare", today, { ...trip, start: "2026-12-01" })).toBe(0);
    expect(leastDays("city", today, trip)).toBe(0);
  });
});

describe("dateOnLoad", () => {
  const trip = { cities: [], start: "2026-12-25" };

  it("selects a loaded trip's first day only in the comparison", () => {
    expect(dateOnLoad("compare", trip)).toBe("2026-12-25");
    expect(dateOnLoad("city", trip)).toBeNull();
    expect(dateOnLoad("compare", { cities: [] })).toBeNull();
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
