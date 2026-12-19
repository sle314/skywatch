import { describe, expect, it } from "vitest";
import { haversineKm, nearestPoint, pointAtKm, sampleRoute, thinPoints } from "@/routing/geometry";
import type { RoutePoint } from "@/routing/types";

const point = (km: number, seconds = km * 36): RoutePoint => ({
  latitude: 45,
  longitude: 15 + km / 100,
  km,
  seconds,
});

describe("haversineKm", () => {
  it("measures great-circle distance", () => {
    const zagreb = { latitude: 45.8131, longitude: 15.9819 };
    const ljubljana = { latitude: 46.0569, longitude: 14.5058 };
    expect(haversineKm(zagreb, ljubljana)).toBeCloseTo(117.2, 0);
    expect(haversineKm(zagreb, zagreb)).toBe(0);
  });
});

describe("nearestPoint", () => {
  it("finds the route's point nearest a place, the earlier of two passes", () => {
    const there = [0, 10, 20].map((km) => point(km));
    const back = [10, 0].map((km) => ({ ...point(km), km: 40 - km }));
    expect(nearestPoint([...there, ...back], { latitude: 45.01, longitude: 15.11 })?.km).toBe(10);
    expect(nearestPoint([], { latitude: 45, longitude: 15 })).toBeNull();
  });
});

describe("thinPoints", () => {
  it("keeps a point per step, and always the first and last", () => {
    const points = [0, 0.3, 0.6, 1.1, 1.4, 2.2, 2.3].map((km) => point(km));
    expect(thinPoints(points, 1).map((p) => p.km)).toEqual([0, 1.1, 2.2, 2.3]);
  });

  it("leaves short lines alone", () => {
    const points = [point(0), point(0.2)];
    expect(thinPoints(points, 1)).toBe(points);
  });
});

describe("pointAtKm", () => {
  const points = [point(0, 0), point(10, 600), point(30, 1200)];

  it("interpolates position and time between points", () => {
    const at = pointAtKm(points, 20);
    expect(at?.km).toBe(20);
    expect(at?.seconds).toBe(900);
    expect(at?.longitude).toBeCloseTo(15.2);
  });

  it("goes the short way across the antimeridian", () => {
    const east = { latitude: -17, longitude: 179.5, km: 0, seconds: 0 };
    const west = { latitude: -17, longitude: -179.5, km: 100, seconds: 3600 };
    expect(pointAtKm([east, west], 25)?.longitude).toBeCloseTo(179.75);
    expect(pointAtKm([east, west], 75)?.longitude).toBeCloseTo(-179.75);
    expect(
      pointAtKm(
        [
          { ...west, km: 0 },
          { ...east, km: 100 },
        ],
        50,
      )?.longitude,
    ).toBeCloseTo(-180);
  });

  it("clamps to the ends", () => {
    expect(pointAtKm(points, -5)).toBe(points[0]);
    expect(pointAtKm(points, 99)).toBe(points[2]);
    expect(pointAtKm([], 1)).toBeNull();
  });
});

describe("sampleRoute", () => {
  const points = Array.from({ length: 121 }, (_, km) => point(km));

  it("samples every spacing km, with the end always last", () => {
    expect(sampleRoute(points, 50).map((p) => p.km)).toEqual([0, 50, 100, 120]);
  });

  it("drops a sample too close to the end", () => {
    expect(sampleRoute(points.slice(0, 111), 50).map((p) => p.km)).toEqual([0, 50, 110]);
  });

  it("handles short and empty routes", () => {
    expect(sampleRoute(points.slice(0, 11), 50).map((p) => p.km)).toEqual([0, 10]);
    expect(sampleRoute([point(0)], 50)).toHaveLength(1);
    expect(sampleRoute([], 50)).toEqual([]);
  });
});
