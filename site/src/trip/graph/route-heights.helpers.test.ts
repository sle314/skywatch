import { describe, expect, it } from "vitest";
import type { RoutePoint } from "@/routing/types";
import { heightSamples, MAX_HEIGHT_SAMPLES, withHeights } from "@/trip/graph/route-heights.helpers";

/** A point every `stepKm` along a straight road, `count` of them. */
const road = (count: number, stepKm = 1): RoutePoint[] =>
  Array.from({ length: count }, (_, index) => ({
    latitude: 45,
    longitude: 15 + index * 0.01,
    km: index * stepKm,
    seconds: index * stepKm * 36,
  }));

describe("heightSamples", () => {
  it("takes a point every 3 km, with both ends", () => {
    const samples = heightSamples(road(12));
    expect(samples.map((point) => point.km)).toEqual([0, 3, 6, 9, 11]);
  });

  it("spreads them further on a long route, to at most 3 requests' worth", () => {
    // 3,000 km at a point a km: every 10.07 km rather than every 3.
    const samples = heightSamples(road(3001));
    expect(samples.length).toBeLessThanOrEqual(MAX_HEIGHT_SAMPLES);
    expect(samples.length).toBeGreaterThan(MAX_HEIGHT_SAMPLES * 0.7);
    expect(samples.at(-1)?.km).toBe(3000);
  });
});

describe("withHeights", () => {
  it("gives each sample its height and the points between their share of the way", () => {
    const points = road(5);
    const samples = [points[0], points[2], points[4]].filter((point) => point !== undefined);
    const high = withHeights(points, samples, [100, 1370, 300]);
    expect(high.map((point) => point.altitude)).toEqual([100, 735, 1370, 835, 300]);
    expect(high[1]).toMatchObject({ km: 1, seconds: 36 });
  });

  it("interpolates over a sample whose height is unknown", () => {
    const points = road(5);
    const samples = [points[0], points[2], points[4]].filter((point) => point !== undefined);
    const high = withHeights(points, samples, [100, null, 300]);
    expect(high.map((point) => point.altitude)).toEqual([100, 150, 200, 250, 300]);
    expect(withHeights(points, samples, [null, null, null])).toBe(points);
  });

  it("leaves the points as they are without heights", () => {
    const points = road(3);
    expect(withHeights(points, points, [])).toBe(points);
  });
});
