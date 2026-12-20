import { describe, expect, it } from "vitest";
import {
  EARTH_RADIUS_KM,
  haversineKm,
  nearestPoint,
  pointAtKm,
  projectOnRoute,
  radians,
  routeBetween,
  sampleRoute,
  thinPoints,
} from "@/routing/geometry";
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

describe("projectOnRoute", () => {
  const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;
  // Due north from 45° N, 15° E, so a degree of latitude is KM_PER_DEGREE km of road.
  const north = (km: number, seconds = km * 36): RoutePoint => ({
    latitude: 45 + km / KM_PER_DEGREE,
    longitude: 15,
    km,
    seconds,
  });
  const beside = (km: number, eastKm: number) => ({
    latitude: 45 + km / KM_PER_DEGREE,
    longitude: 15 + eastKm / (KM_PER_DEGREE * Math.cos(radians(45 + km / KM_PER_DEGREE))),
  });

  it("places a town between two far-apart points where it lies along the road", () => {
    const points = [north(0), north(100)];
    const town = beside(37, 2);
    const projection = projectOnRoute(points, town);
    expect(projection?.at.km).toBeCloseTo(37, 1);
    expect(projection?.at.seconds).toBeCloseTo(37 * 36, -1);
    expect(projection?.offRoadKm).toBeCloseTo(2, 1);
    expect(nearestPoint(points, town)?.km).toBe(0);
  });

  it("clamps to the route's ends, and takes the earlier of two passes", () => {
    expect(projectOnRoute([north(0), north(10)], beside(-5, 0))?.at.km).toBe(0);
    const there = [0, 10, 20].map((km) => north(km));
    const back = [10, 0].map((km) => ({ ...north(km), km: 40 - km }));
    expect(projectOnRoute([...there, ...back], beside(5, 1))?.at.km).toBeCloseTo(5, 1);
    expect(projectOnRoute([], beside(5, 1))).toBeNull();
  });

  it("measures the short way across ±180° longitude", () => {
    const points = [
      { latitude: 0, longitude: 179.9, km: 0, seconds: 0 },
      { latitude: 0, longitude: -179.9, km: 22.2, seconds: 1000 },
    ];
    const projection = projectOnRoute(points, { latitude: 0.01, longitude: 180 });
    expect(projection?.at.km).toBeCloseTo(11.1, 1);
    expect(projection?.offRoadKm).toBeCloseTo(1.1, 1);
  });
});

describe("routeBetween", () => {
  it("keeps the points strictly between, with interpolated ends", () => {
    const points = [0, 10, 20, 30].map((km) => point(km));
    expect(routeBetween(points, 5, 20).map((entry) => entry.km)).toEqual([5, 10, 20]);
    expect(routeBetween(points, 10, 10).map((entry) => entry.km)).toEqual([10, 10]);
    expect(routeBetween(points, -5, 99).map((entry) => entry.km)).toEqual([0, 10, 20, 30]);
    expect(routeBetween([], 0, 1)).toEqual([]);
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
