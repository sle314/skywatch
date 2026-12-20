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
      new Set(["2"]),
      false,
      t,
    );
    expect(rows.map((row) => row.list.id)).toEqual(["1", "2"]);
    expect(rows[0]).toMatchObject({
      summary: "savedLists.summaryDays 2|3|Lisbon → Oslo",
      firstDay: "lists.firstDay Mon, Dec 21",
      openLabel: "lists.openList Trip",
      routeLabel: "lists.openRoute Trip",
      deleteLabel: "lists.deleteList Trip",
      unsaved: null,
      canEdit: true,
      edit: "lists.edit",
      editLabel: "lists.editList Trip",
    });
    // One place makes no route.
    expect(rows[1]).toMatchObject({
      summary: "savedLists.summary 1|1|Oslo",
      firstDay: null,
      routeLabel: null,
    });
  });

  it("opens no route for a round trip with nowhere to turn back at", () => {
    const [row] = listsPageView(
      [{ id: "1", name: "Home", cities: [oslo, { ...oslo, id: "b~2", day: 1 }] }],
      new Set(),
      false,
      t,
    );
    expect(row?.routeLabel).toBeNull();
  });

  it("marks a list with a draft being edited, to continue", () => {
    const [row] = listsPageView(
      [{ id: "1", name: "Trip", cities: [lisbon] }],
      new Set(["1"]),
      false,
      t,
    );
    expect(row).toMatchObject({
      unsaved: "lists.unsavedChanges",
      edit: "lists.continueEditing",
      editLabel: "lists.continueEditingList Trip",
    });
  });

  it("offers no editing of lists held for an account out of reach", () => {
    const [row] = listsPageView([{ id: "1", name: "Trip", cities: [lisbon] }], new Set(), true, t);
    expect(row?.canEdit).toBe(false);
  });

  it("has no cards for no lists", () => {
    expect(listsPageView([], new Set(), false, t)).toEqual([]);
  });
});
