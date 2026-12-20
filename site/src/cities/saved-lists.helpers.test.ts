import { describe, expect, it, vi } from "vitest";
import {
  DuplicateListNameError,
  InvalidListError,
  ListTooLongError,
  SavedListsUnreadableError,
} from "@/cities/city-lists";
import {
  listDraft,
  listWriteError,
  savedListsView,
  updateDraft,
} from "@/cities/saved-lists.helpers";
import { loadedTrip, tripStart } from "@/cities/working-trip";

describe("savedListsView", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;

  it("sums up each list's route in order", () => {
    const cities = ["Lisbon", "Porto"].map((name, i) => ({
      id: String(i),
      name,
      country: "",
      latitude: 0,
      longitude: 0,
    }));
    const [row] = savedListsView([{ id: "a", name: "Trip", cities }], t);
    expect(row?.summary).toBe('savedLists.summary {"count":2,"days":1,"route":"Lisbon → Porto"}');
    expect(row?.loadLabel).toBe('savedLists.loadList {"name":"Trip"}');
  });

  it("says how many days a list with days runs over", () => {
    const cities = ["Lisbon", "Porto"].map((name, i) => ({
      id: String(i),
      name,
      country: "",
      latitude: 0,
      longitude: 0,
      day: i * 2,
    }));
    const [row] = savedListsView([{ id: "a", name: "Trip", cities }], t);
    expect(row?.summary).toBe(
      'savedLists.summaryDays {"count":2,"days":3,"route":"Lisbon → Porto"}',
    );
  });
});

describe("listDraft", () => {
  const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };

  it("keeps the trip's first day only when it has one", () => {
    expect(listDraft("Trip", [city], undefined)).toEqual({ name: "Trip", cities: [city] });
    expect(listDraft("Trip", [{ ...city, day: 1 }], "2026-12-21")).toEqual({
      name: "Trip",
      cities: [{ ...city, day: 1 }],
      start: "2026-12-21",
    });
  });
});

describe("updateDraft", () => {
  const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };
  const reachable = ["2026-12-20", "2026-12-31", "2027-01-04"];

  it("keeps the departure of a route reached within its first day", () => {
    const route = { id: "r", name: "Route", cities: [city], start: "2026-12-31" };
    const trip = loadedTrip(route, reachable);
    const start = tripStart(trip, { shown: "2026-12-31", compare: true });
    expect(start).toBeUndefined();
    expect(updateDraft(route, trip.cities, start)).toEqual({
      name: "Route",
      cities: [city],
      start: "2026-12-31",
    });
  });

  it("goes by the trip's own first day once it has days", () => {
    const list = { id: "r", name: "Route", cities: [city], start: "2026-12-31" };
    const days = [{ ...city, day: 1 }];
    expect(updateDraft(list, days, "2026-12-21")).toMatchObject({ start: "2026-12-21" });
    expect(updateDraft(list, days, undefined)).toEqual({ name: "Route", cities: days });
  });
});

describe("listWriteError", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;

  it("tells a taken name, a list too long or invalid, unreadable lists and a refused write apart", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(listWriteError(new DuplicateListNameError(), t)).toBe("savedLists.duplicate");
      expect(warn).not.toHaveBeenCalled();
      expect(listWriteError(new ListTooLongError(), t)).toBe('savedLists.tooLong {"max":250}');
      expect(warn).not.toHaveBeenCalled();
      expect(listWriteError(new InvalidListError(), t)).toBe("savedLists.invalid");
      expect(warn).toHaveBeenCalledWith("city_list_save_failed", { error: "invalid_city_list" });
      expect(listWriteError(new SavedListsUnreadableError(), t)).toBe("savedLists.unreadable");
      expect(listWriteError(new DOMException("full", "QuotaExceededError"), t)).toBe(
        "savedLists.storageFailed",
      );
      expect(warn).toHaveBeenCalledWith("city_list_save_failed", { error: "full" });
    } finally {
      warn.mockRestore();
    }
  });
});
