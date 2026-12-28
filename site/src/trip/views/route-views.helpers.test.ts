import { describe, expect, it } from "vitest";
import { routeViewOf, withReturningView, withRouteView } from "@/trip/views/route-views.helpers";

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
