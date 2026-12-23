import { describe, expect, it } from "vitest";
import fixture from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };
import {
  maxPointsOf,
  parseRoutes,
  routeRequestBody,
} from "@/routing/providers/graphhopper.helpers";

const zagreb = { latitude: 45.8131, longitude: 15.9819 };
const graz = { latitude: 47.07, longitude: 15.44 };
const ljubljana = { latitude: 46.0569, longitude: 14.5058 };

describe("maxPointsOf", () => {
  it("is the free plan's 5 unless set, kept from 2 to the app's own limit", () => {
    expect(maxPointsOf({})).toBe(5);
    expect(maxPointsOf({ GRAPHHOPPER_MAX_POINTS: " 30 " })).toBe(30);
    expect(maxPointsOf({ GRAPHHOPPER_MAX_POINTS: "1" })).toBe(2);
    expect(maxPointsOf({ GRAPHHOPPER_MAX_POINTS: "200" })).toBe(50);
  });

  it("falls back to 5 for anything not a whole number", () => {
    for (const junk of ["", "five", "5.5", "Infinity"]) {
      expect(maxPointsOf({ GRAPHHOPPER_MAX_POINTS: junk })).toBe(5);
    }
  });
});

describe("routeRequestBody", () => {
  it("asks for alternatives between two points, as lon/lat pairs", () => {
    const body = routeRequestBody([zagreb, ljubljana], 3);
    expect(body.points).toEqual([
      [15.9819, 45.8131],
      [14.5058, 46.0569],
    ]);
    expect(body.algorithm).toBe("alternative_route");
    expect(body["alternative_route.max_paths"]).toBe(3);
    expect(body.details).toEqual(["time", "distance", "street_ref", "country", "road_environment"]);
    expect(body.points_encoded).toBe(false);
    expect(body.instructions).toBe(true);
  });

  it("asks for one path through the stops between", () => {
    const body = routeRequestBody([zagreb, graz, ljubljana], 3);
    expect(body.algorithm).toBeUndefined();
    expect(body.points).toHaveLength(3);
    const through = routeRequestBody([zagreb, graz, zagreb, graz, ljubljana], 3);
    expect(through.algorithm).toBeUndefined();
    expect(Object.keys(through).some((key) => key.startsWith("alternative_route"))).toBe(false);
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

  it("marks the ferries from where they board to where they land, one by one", () => {
    expect(routes?.[0]?.ferries).toEqual([]);
    const path = structuredClone(fixture.paths[0]) as Record<string, unknown> & {
      details: Record<string, unknown>;
    };
    path.details.road_environment = [
      [0, 3, "road"],
      [3, 4, "ferry"],
      [4, 5, "ferry"],
      [5, 6, "road"],
      [6, 7, "ferry"],
    ];
    const [route] = parseRoutes({ paths: [path] }) ?? [];
    const kmAt = (index: number) => route?.points[index]?.km;
    expect(route?.ferries).toEqual([
      { fromKm: 40.1, toKm: kmAt(5) },
      { fromKm: kmAt(6), toKm: 140.25 },
    ]);
  });

  describe("the stop on the way", () => {
    const throughVia = () => {
      const path = structuredClone(fixture.paths[0]) as Record<string, unknown>;
      path.snapped_waypoints = {
        type: "LineString",
        coordinates: [
          [15.9819, 45.8131],
          [15.5001, 45.9001],
          [14.5058, 46.0569],
        ],
      };
      return path;
    };

    it("is reached where the instruction saying so starts", () => {
      expect(routes?.[0]?.vias).toBeUndefined();
      const path = throughVia();
      path.instructions = [
        { sign: 0, interval: [0, 2], distance: 30_000, time: 1_200_000 },
        { sign: 2, interval: [2, 3], distance: 10_100, time: 600_000 },
        { sign: 5, interval: [3, 3], distance: 0, time: 0 },
        { sign: 4, interval: [7, 7], distance: 0, time: 0 },
      ];
      // Snapped near the sixth point, so only the instruction gives the fourth.
      path.snapped_waypoints = {
        type: "LineString",
        coordinates: [
          [15.9819, 45.8131],
          [14.9, 46],
          [14.5058, 46.0569],
        ],
      };
      const [route] = parseRoutes({ paths: [path] }, 1) ?? [];
      // The fourth point, where the first time interval ends.
      expect(route?.vias).toEqual([{ km: 40.1, seconds: 1800 }]);
    });

    it("falls back to the path's point it was snapped to", () => {
      const [route] = parseRoutes({ paths: [throughVia()] }, 1) ?? [];
      expect(route?.vias).toEqual([{ km: 40.1, seconds: 1800 }]);
    });

    it("takes the later of two passes by the spot it was snapped to", () => {
      const coordinates = [
        [15, 45],
        [15.1, 45],
        [15.2, 45],
        [15.1, 45],
        [15.1, 45.1],
      ];
      const path = {
        distance: 40_000,
        time: 1_800_000,
        points: { type: "LineString", coordinates },
        snapped_waypoints: {
          type: "LineString",
          coordinates: [
            [15, 45],
            [15.1, 45],
            [15.1, 45.1],
          ],
        },
      };
      const [route] = parseRoutes({ paths: [path] }, 1) ?? [];
      expect(route?.vias?.[0]?.km).toBe(route?.points[3]?.km);
    });
  });

  describe("several stops on the way", () => {
    const instruction = (sign: number, at: number) => ({ sign, interval: [at, at] });

    it("are reached where each instruction saying so starts, in order", () => {
      const path = structuredClone(fixture.paths[0]) as Record<string, unknown>;
      path.instructions = [
        instruction(0, 0),
        instruction(5, 3),
        instruction(5, 5),
        instruction(4, 7),
      ];
      const [route] = parseRoutes({ paths: [path] }, 2) ?? [];
      expect(route?.vias?.map((via) => via.km)).toEqual([40.1, route?.points[5]?.km]);
    });

    // East to 15.2, back west to 15, then east again to 15.2: spots A (15.1), B (15.2), A.
    const coordinates = [15, 15.1, 15.2, 15.1, 15, 15.1, 15.2].map((lon) => [lon, 45]);
    const aba = (instructions: unknown[]) => ({
      distance: 60_000,
      time: 2_400_000,
      points: { type: "LineString", coordinates },
      instructions,
      snapped_waypoints: {
        type: "LineString",
        coordinates: [
          [15, 45],
          [15.1, 45],
          [15.2, 45],
          [15.1, 45],
          [15.2, 45],
        ],
      },
    });

    it("fall back to the snapped spots when the instructions don't name each, A → B → A", () => {
      // One "reached" instruction for three stops: too few to trust.
      const [route] = parseRoutes({ paths: [aba([instruction(5, 1)])] }, 3) ?? [];
      const km = (index: number) => route?.points[index]?.km;
      expect(route?.vias?.map((via) => via.km)).toEqual([km(1), km(2), km(5)]);
    });

    it("are left out when neither instructions nor snapped spots fit", () => {
      const [route] = parseRoutes({ paths: [aba([])] }, 2) ?? [];
      expect(route?.vias).toBeUndefined();
    });

    it("are left out for a route without any", () => {
      const [route] = parseRoutes({ paths: [aba([instruction(5, 1)])] }) ?? [];
      expect(route?.vias).toBeUndefined();
    });
  });

  it("spreads time by distance when there are no time details", () => {
    const path = structuredClone(fixture.paths[1]) as Record<string, unknown>;
    path.details = {};
    const [route] = parseRoutes({ paths: [path] }) ?? [];
    expect(route?.points.at(-1)?.seconds).toBe(6600);
    expect(route?.roads).toEqual([]);
    expect(route?.countries).toEqual([]);
    expect(route?.ferries).toEqual([]);
  });

  it("rejects answers that aren't routes", () => {
    expect(parseRoutes({ message: "Cannot find point 0" })).toBeNull();
    expect(parseRoutes({ paths: [] })).toBeNull();
    expect(
      parseRoutes({ paths: [{ distance: 1, time: 1, points: { coordinates: [] } }] }),
    ).toBeNull();
  });
});
