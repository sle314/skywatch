import { describe, expect, it } from "vitest";
import {
  EARTH_RADIUS_KM,
  ferryAt,
  ferrySpans,
  haversineKm,
  highestBetween,
  nearestInOrder,
  nearestPoint,
  pointAtKm,
  pointAtSeconds,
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

describe("nearestInOrder", () => {
  const spot = (east: number) => ({ latitude: 45, longitude: 15 + east / 100 });
  // A path east to 30, back west to 0, then east to 20: it passes most spots three times.
  const line = [0, 10, 20, 30, 20, 10, 0, 10, 20].map(spot);

  it("never goes back along the route", () => {
    const indices = nearestInOrder(line, [spot(30), spot(0), spot(20)]);
    expect(indices).toEqual([3, 6, 8]);
  });

  it("gives each pass of a spot met twice to its own stop, A → B → A", () => {
    expect(nearestInOrder(line, [spot(10), spot(30), spot(10)])).toEqual([1, 3, 7]);
  });

  it("lets the total decide, not each spot's own nearest point", () => {
    // The second spot alone is nearest point 1, which comes before the first spot's only pass.
    const path = [0, 10, 20, 30].map(spot);
    const nearSecond = { latitude: 45.001, longitude: 15.1 };
    expect(nearestInOrder(path, [spot(30), nearSecond])).toEqual([3, 3]);
  });

  it("takes the later of two passes for one spot, and the first then the last for a repeat", () => {
    const twice = [0, 10, 20, 10, 0].map(spot);
    expect(nearestInOrder(twice, [spot(10)])).toEqual([3]);
    expect(nearestInOrder(twice, [spot(10), spot(10)])).toEqual([1, 3]);
  });

  it("places nothing on an empty route", () => {
    expect(nearestInOrder([], [spot(0)])).toEqual([]);
    expect(nearestInOrder(line, [])).toEqual([]);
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

describe("altitude between points", () => {
  const high = (km: number, altitude?: number): RoutePoint => ({
    ...point(km, km * 36),
    ...(altitude === undefined ? {} : { altitude }),
  });

  it("is interpolated wherever a point between two is made", () => {
    const points = [high(0, 200), high(10, 400)];
    expect(pointAtKm(points, 5)?.altitude).toBe(300);
    expect(pointAtSeconds(points, 180)?.altitude).toBe(300);
    // A town beside the middle of the segment.
    const town = { latitude: 45.01, longitude: 15.05 };
    expect(projectOnRoute(points, town)?.at.altitude).toBeCloseTo(300, 0);
  });

  it("is left out when a neighbour has none", () => {
    const points = [high(0, 200), high(10)];
    expect(pointAtKm(points, 5)).not.toHaveProperty("altitude");
    expect(pointAtSeconds(points, 180)).not.toHaveProperty("altitude");
    expect(projectOnRoute(points, { latitude: 45.01, longitude: 15.05 })?.at).not.toHaveProperty(
      "altitude",
    );
  });
});

describe("highestBetween", () => {
  const high = (km: number, altitude: number): RoutePoint => ({ ...point(km), altitude });
  const points = [high(0, 100), high(10, 1370), high(20, 300), high(30, 900)];

  it("finds the highest point between two stops, with its km", () => {
    expect(highestBetween(points, 0, 30)).toEqual({ altitude: 1370, km: 10 });
    // From halfway down the pass: that end, interpolated, is the highest.
    expect(highestBetween(points, 15, 25)).toEqual({ altitude: 835, km: 15 });
  });

  it("is null without altitudes", () => {
    expect(highestBetween([point(0), point(10)], 0, 10)).toBeNull();
  });
});

describe("pointAtSeconds", () => {
  // A ferry's wait: 10 to 12 km take no time.
  const points = [point(0, 0), point(10, 600), point(12, 600), point(30, 1200)];

  it("interpolates position, km and time between points", () => {
    const at = pointAtSeconds(points, 900);
    expect(at?.km).toBe(21);
    expect(at?.seconds).toBe(900);
    expect(at?.longitude).toBeCloseTo(15.21);
  });

  it("clamps to the route's ends", () => {
    expect(pointAtSeconds(points, -5)).toBe(points[0]);
    expect(pointAtSeconds(points, 5000)).toBe(points[3]);
    expect(pointAtSeconds([], 5)).toBeNull();
  });

  it("answers the first point of a stretch of equal seconds", () => {
    expect(pointAtSeconds(points, 600)).toBe(points[1]);
  });
});

describe("ferryAt", () => {
  // 100 km/h to km 100, a 60 km ferry for 3 h to km 160, then the road.
  const points = [
    point(0, 0),
    point(100, 3600),
    point(120, 7200),
    point(140, 10_800),
    point(160, 14_400),
    point(260, 18_000),
  ];
  const ferries = [{ fromKm: 100, toKm: 160 }];

  it("answers the whole crossing around a time on it, from boarding to landing", () => {
    const crossing = { from: { km: 100, seconds: 3600 }, to: { km: 160, seconds: 14_400 } };
    expect(ferryAt(points, ferries, 9000)).toMatchObject(crossing);
    expect(ferryAt(points, ferries, 7200)).toMatchObject(crossing);
  });

  it("interpolates a crossing's ends between the route's points", () => {
    const ferry = ferryAt(points, [{ fromKm: 110, toKm: 150 }], 9000);
    expect(ferry?.from).toMatchObject({ km: 110, seconds: 5400 });
    expect(ferry?.to).toMatchObject({ km: 150, seconds: 12_600 });
  });

  it("answers null on the road, at the quays, or where no ferry is marked", () => {
    expect(ferryAt(points, ferries, 1800)).toBeNull();
    expect(ferryAt(points, ferries, 3600)).toBeNull();
    expect(ferryAt(points, ferries, 14_400)).toBeNull();
    expect(ferryAt(points, ferries, 16_000)).toBeNull();
    // As slow as a ferry, but a road: only a marked crossing counts.
    expect(ferryAt(points, [], 9000)).toBeNull();
    expect(ferryAt([], ferries, 1000)).toBeNull();
  });

  it("gives each crossing's seconds from boarding to landing", () => {
    expect(ferrySpans(points, [{ fromKm: 110, toKm: 160 }])).toEqual([
      { fromSeconds: 5400, toSeconds: 14_400 },
    ]);
    expect(ferrySpans([], ferries)).toEqual([]);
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
