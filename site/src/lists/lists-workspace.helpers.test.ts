import { describe, expect, it } from "vitest";
import { listsPageView } from "@/lists/lists-workspace.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

describe("listsPageView", () => {
  it("makes a card per list, in the order kept", () => {
    const rows = listsPageView(
      [
        { id: "1", name: "Trip", cities: [lisbon, { ...oslo, day: 2 }], start: "2026-12-21" },
        { id: "2", name: "Home", cities: [oslo] },
      ],
      t,
    );
    expect(rows.map((row) => row.list.id)).toEqual(["1", "2"]);
    expect(rows[0]).toMatchObject({
      summary: "savedLists.summaryDays 2|3|Lisbon → Oslo",
      firstDay: "lists.firstDay Mon, Dec 21",
      openLabel: "lists.openList Trip",
      deleteLabel: "lists.deleteList Trip",
    });
    expect(rows[1]).toMatchObject({ summary: "savedLists.summary 1|1|Oslo", firstDay: null });
  });

  it("has no cards for no lists", () => {
    expect(listsPageView([], t)).toEqual([]);
  });
});
