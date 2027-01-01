import { describe, expect, it } from "vitest";
import {
  openView,
  routeViewOf,
  withReturningView,
  withRouteView,
} from "@/trip/views/route-views.helpers";

describe("the route view's tab in the address", () => {
  it("reads Days unless another tab is named, and writes one view at most", () => {
    expect(routeViewOf(new URLSearchParams("spacing=50"))).toBe("days");
    expect(routeViewOf(new URLSearchParams("view=chart"))).toBe("days");
    expect(routeViewOf(new URLSearchParams("view=map"))).toBe("map");
    expect(withRouteView("spacing=50&view=map", "graphs")).toBe("spacing=50&view=graphs");
    expect(withRouteView("spacing=50&view=map", "days")).toBe("spacing=50");
    const returning = (query: string) =>
      withReturningView(new URLSearchParams(query), "map").toString();
    expect(returning("spacing=50")).toBe("spacing=50&view=map");
    expect(returning("spacing=50&view=graphs")).toBe("spacing=50&view=graphs");
  });
});

describe("openView", () => {
  const comparing = { on: true, emptySelected: false, searching: false };

  it("opens Trips only while comparing, and always while a new trip waits for its places", () => {
    expect(openView("trips", { ...comparing, on: false }, true).view).toBe("days");
    expect(openView("map", { ...comparing, emptySelected: true }, false)).toEqual({
      view: "trips",
      shown: true,
      onlyTrips: true,
    });
    expect(openView("trips", { ...comparing, searching: true }, false).shown).toBe(true);
    expect(openView("days", { ...comparing, searching: true }, false).shown).toBe(false);
  });
});
