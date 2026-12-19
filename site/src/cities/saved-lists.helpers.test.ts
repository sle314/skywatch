import { describe, expect, it } from "vitest";
import { savedListsView } from "@/cities/saved-lists.helpers";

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
    expect(row?.summary).toBe('savedLists.summary {"count":2,"route":"Lisbon → Porto"}');
    expect(row?.loadLabel).toBe('savedLists.loadList {"name":"Trip"}');
  });
});
