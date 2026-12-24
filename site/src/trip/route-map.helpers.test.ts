import { describe, expect, it } from "vitest";
import type { Route, RoutePoint } from "@/routing/types";
import { routeBounds, routeLines, routeMapView } from "@/trip/route-map.helpers";

const point = (latitude: number, longitude: number): RoutePoint => ({
  latitude,
  longitude,
  km: 0,
  seconds: 0,
});

const route = (id: string, points: RoutePoint[]): Route => ({
  id,
  distanceKm: 0,
  durationSeconds: 0,
  points,
  roads: [],
  countries: [],
  ferries: [],
});

describe("routeLines", () => {
  it("draws one route, selected", () => {
    expect(routeLines([route("a", [point(45, 15), point(46, 16)])], 0)).toEqual([
      {
        id: "a",
        points: [
          [45, 15],
          [46, 16],
        ],
        selected: true,
      },
    ]);
  });

  it("puts the selected route last, over the others", () => {
    const lines = routeLines(
      [route("a", [point(1, 1)]), route("b", [point(2, 2)]), route("c", [point(3, 3)])],
      1,
    );
    expect(lines.map((line) => [line.id, line.selected])).toEqual([
      ["a", false],
      ["c", false],
      ["b", true],
    ]);
  });

  it("keeps the points in order as [lat, lng]", () => {
    const [line] = routeLines([route("a", [point(45, 15), point(44, 14), point(43, 13)])], 0);
    expect(line?.points).toEqual([
      [45, 15],
      [44, 14],
      [43, 13],
    ]);
  });
});

describe("routeBounds", () => {
  it("frames one route", () => {
    expect(routeBounds([route("a", [point(45, 15), point(38, -9), point(44, 2)])])).toEqual([
      [38, -9],
      [45, 15],
    ]);
  });

  it("frames every route together", () => {
    const bounds = routeBounds([
      route("a", [point(45, 15), point(40, 0)]),
      route("b", [point(47, 10), point(39, 5)]),
    ]);
    expect(bounds).toEqual([
      [39, 0],
      [47, 15],
    ]);
  });

  it("has nothing to frame without routes or points", () => {
    expect(routeBounds([])).toBeNull();
    expect(routeBounds([route("a", [])])).toBeNull();
  });

  it("frames a route with more points than a call can take as arguments", () => {
    const points = Array.from({ length: 200_000 }, (_, index) =>
      point(40 + index / 100_000, 10 - index / 100_000),
    );
    expect(routeBounds([route("a", points)])).toEqual([
      [40, 10 - 199_999 / 100_000],
      [40 + 199_999 / 100_000, 10],
    ]);
  });
});

describe("routeMapView", () => {
  it("hands the routes found through as they are, with the chosen one", () => {
    const found = [route("a", [point(1, 1)])];
    const view = routeMapView(found, 0);
    expect(view?.found).toBe(found);
    expect(view?.selected).toBe(0);
  });

  it("has no map before routes are found", () => {
    expect(routeMapView(null, 0)).toBeNull();
    expect(routeMapView([], 0)).toBeNull();
  });
});
