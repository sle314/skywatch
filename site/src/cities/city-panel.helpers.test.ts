import { describe, expect, it } from "vitest";
import { cityPanelView, dragTransform } from "@/cities/city-panel.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join(",")}` : ""}`;

describe("cityPanelView", () => {
  const lisbon = { id: "a", name: "Lisbon", country: "PT", latitude: 38.71667, longitude: -9.1 };
  const oslo = { id: "b", name: "Oslo", country: "NO", latitude: 59.9, longitude: 10.7 };

  it("marks the selected city and names each row's buttons", () => {
    const view = cityPanelView([lisbon, oslo], "b", t);
    expect(view.rows.map((row) => row.selected)).toEqual([false, true]);
    expect(view.rows[0]?.coordinates).toBe("38.7167, -9.1000");
    expect(view.rows[0]?.removeLabel).toBe("cities.remove Lisbon");
    expect(view.count).toBe("cities.count 2");
    expect(view.canReverse).toBe(true);
  });

  it("knows when there is nothing to show or reverse", () => {
    expect(cityPanelView([], null, t)).toMatchObject({ empty: true, canReverse: false });
    expect(cityPanelView([lisbon], null, t).canReverse).toBe(false);
  });
});

describe("dragTransform", () => {
  it("moves whole pixels and leaves a resting row alone", () => {
    expect(dragTransform({ x: 0.4, y: 12.6 })).toBe("translate3d(0px, 13px, 0)");
    expect(dragTransform(null)).toBeUndefined();
  });
});
