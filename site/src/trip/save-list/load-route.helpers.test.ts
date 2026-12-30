import { describe, expect, it } from "vitest";
import { savedRoutesView } from "@/trip/save-list/load-route.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const route = { address: "from=x", stamp: "s" };

describe("savedRoutesView", () => {
  it("offers only the routes kept with their settings", () => {
    const rows = savedRoutesView(
      [
        { id: "1", name: "Cities", cities: [lisbon, oslo] },
        { id: "2", name: "Drive", cities: [lisbon, oslo], route },
      ],
      t,
    );
    expect(rows).toEqual([
      {
        list: expect.objectContaining({ id: "2" }),
        summary: "savedLists.summary 2|1|Lisbon → Oslo",
        label: "trip.loadRouteOpen Drive",
      },
    ]);
  });
});
