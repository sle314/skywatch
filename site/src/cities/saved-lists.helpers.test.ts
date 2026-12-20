import { describe, expect, it } from "vitest";
import { listDraft, savedListsView } from "@/cities/saved-lists.helpers";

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
