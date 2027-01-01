import { describe, expect, it } from "vitest";
import { parseTrip } from "@/trip/address/trip-url";
import { type Comparison, NO_COMPARISON } from "@/trip/comparison/comparison.helpers";
import {
  laterDays,
  nightsByHours,
  quickAdds,
  shiftedHours,
  withHours,
  withoutNights,
} from "@/trip/comparison/quick-adds.helpers";

const now = new Date(2026, 11, 19, 9, 30);
const trip = (depart: string, extra = "") =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}${extra}`;
const shown = trip("2026-12-19T10:00");
const settings = (query: string | null) => parseTrip(new URLSearchParams(query ?? ""));
const comparing = (others: string[]): Comparison => ({
  others: others.map((each, index) => ({ id: `c${index}`, trip: each })),
  selectedAt: 0,
  selectedId: "shown",
});
const addsOf = (comparison: Comparison, selected = shown, routesFound = 1) =>
  Object.fromEntries(
    quickAdds(comparison, selected, { now, routesFound }).map((each) => [each.add, each]),
  );

describe("quick add builders", () => {
  it("moves the departure by days or hours, keeping the rest", () => {
    expect(settings(laterDays(shown, 2)).depart).toBe("2026-12-21T10:00");
    expect(settings(shiftedHours(shown, -2)).depart).toBe("2026-12-19T08:00");
  });

  it("changes the hours a day or drops the nights, clearing chosen nights and leaving times", () => {
    const planned = trip(
      "2026-12-19T10:00",
      "&drive=6&night=Lyon%2CFrance%2C45.76%2C4.84~3&leave=07%3A00",
    );
    expect(settings(withHours(planned, 2))).toMatchObject({ drive: [8], nights: [], leaveAt: [] });
    expect(settings(withoutNights(planned))).toMatchObject({ drive: [], nights: [] });
    expect(withHours(trip("2026-12-19T10:00", "&drive=16"), 2)).toBeNull();
    expect(settings(withHours(trip("2026-12-19T10:00", "&drive=6,10"), 2)).drive).toEqual([8, 12]);
    expect(settings(withHours(trip("2026-12-19T10:00", "&drive=16,10"), 2)).drive).toEqual([
      16, 12,
    ]);
    // Driven straight through: more hours is the same trip, fewer splits it from 8.
    expect(withHours(shown, 2)).toBeNull();
    expect(settings(withHours(shown, -2)).drive).toEqual([6]);
    const chosen = trip("2026-12-19T10:00", "&night=Lyon%2CFrance%2C45.76%2C4.84~3");
    expect(settings(nightsByHours(chosen))).toMatchObject({ drive: [8], nights: [] });
  });
});

describe("quickAdds", () => {
  it("adds the next day not yet compared, and says why a button is off", () => {
    const adds = addsOf(comparing([laterDays(shown, 1) ?? ""]));
    expect(adds.nextDay?.trips.map((each) => settings(each).depart)).toEqual(["2026-12-21T10:00"]);
    const leftYesterday = addsOf(NO_COMPARISON, trip("2026-12-18T08:00"));
    expect(leftYesterday.nextDay?.trips.map((each) => settings(each).depart)).toEqual([
      "2026-12-20T08:00",
    ]);
    expect(adds.otherRoutes).toBeUndefined();
    expect(addsOf(NO_COMPARISON, trip("none")).later?.refused).toBe("noDeparture");
    const full = comparing(["1", "2", "3", "4"].map((day) => laterDays(shown, Number(day)) ?? ""));
    expect(addsOf(full).copy?.refused).toBe("full");
  });

  it("offers the other routes found, and a departure past the forecast is refused", () => {
    expect(
      addsOf(NO_COMPARISON, shown, 3).otherRoutes?.trips.map((each) => settings(each).route),
    ).toEqual([1, 2]);
    expect(addsOf(NO_COMPARISON, trip("2027-01-03T10:00")).nextDay?.refused).toBe("outsideWindow");
  });
});
