import { describe, expect, it } from "vitest";
import fixture from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };
import { parseRoutes, routeRequestBody } from "@/routing/providers/graphhopper.helpers";

const zagreb = { latitude: 45.8131, longitude: 15.9819 };
const graz = { latitude: 47.07, longitude: 15.44 };
const ljubljana = { latitude: 46.0569, longitude: 14.5058 };

describe("routeRequestBody", () => {
  it("asks for alternatives between two points, as lon/lat pairs", () => {
    const body = routeRequestBody([zagreb, ljubljana], 3);
    expect(body.points).toEqual([
      [15.9819, 45.8131],
      [14.5058, 46.0569],
    ]);
    expect(body.algorithm).toBe("alternative_route");
    expect(body["alternative_route.max_paths"]).toBe(3);
    expect(body.details).toEqual(["time", "distance", "street_ref", "country"]);
    expect(body.points_encoded).toBe(false);
  });

  it("asks for one path through a stop between", () => {
    const body = routeRequestBody([zagreb, graz, ljubljana], 3);
    expect(body.algorithm).toBeUndefined();
    expect(body.points).toHaveLength(3);
  });
});

describe("parseRoutes", () => {
  const routes = parseRoutes(fixture);

  it("reads every path, with its totals", () => {
    expect(routes).toHaveLength(2);
    expect(routes?.[0]).toMatchObject({ id: "0", distanceKm: 140.3, durationSeconds: 5400 });
    expect(routes?.[1]).toMatchObject({ id: "1", distanceKm: 162.8, durationSeconds: 6600 });
  });

  it("gives each point its distance and driving time from the start", () => {
    const points = routes?.[0]?.points ?? [];
    expect(points[0]).toEqual({ ...zagreb, km: 0, seconds: 0 });
    expect(points.at(-1)).toMatchObject({ ...ljubljana, km: 140.25, seconds: 5400 });
    // The first time interval (30 min) ends at the fourth point, 40.1 km in.
    expect(points[3]).toMatchObject({ km: 40.1, seconds: 1800 });
    const kms = points.map((point) => point.km);
    expect(kms).toEqual(kms.toSorted((a, b) => a - b));
  });

  it("names roads with their length, split where a road has several numbers", () => {
    const roads = routes?.[0]?.roads ?? [];
    expect(roads.map((road) => road.name)).toEqual(["A3", "E70", "A2"]);
    expect(roads[2]?.km).toBeCloseTo(100.2, 1);
  });

  it("lists the countries crossed as two-letter codes", () => {
    expect(routes?.[0]?.countries).toEqual([
      { code: "HR", fromKm: 0 },
      { code: "SI", fromKm: 40.1 },
    ]);
  });

  it("spreads time by distance when there are no time details", () => {
    const path = structuredClone(fixture.paths[1]) as Record<string, unknown>;
    path.details = {};
    const [route] = parseRoutes({ paths: [path] }) ?? [];
    expect(route?.points.at(-1)?.seconds).toBe(6600);
    expect(route?.roads).toEqual([]);
    expect(route?.countries).toEqual([]);
  });

  it("rejects answers that aren't routes", () => {
    expect(parseRoutes({ message: "Cannot find point 0" })).toBeNull();
    expect(parseRoutes({ paths: [] })).toBeNull();
    expect(
      parseRoutes({ paths: [{ distance: 1, time: 1, points: { coordinates: [] } }] }),
    ).toBeNull();
  });
});
