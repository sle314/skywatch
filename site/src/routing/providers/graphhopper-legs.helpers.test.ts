import { describe, expect, it } from "vitest";
import { parseRoutes } from "@/routing/providers/graphhopper.helpers";
import {
  chainCredits,
  isWholeLeg,
  joinedPath,
  legsOf,
  planLimitOf,
} from "@/routing/providers/graphhopper-legs.helpers";

const indices = (count: number) => Array.from({ length: count }, (_, index) => index);

describe("legsOf", () => {
  it("splits the points into legs of at most the plan's points, each starting where one ended", () => {
    expect(legsOf(indices(2), 5)).toEqual([[0, 1]]);
    expect(legsOf(indices(5), 5)).toEqual([[0, 1, 2, 3, 4]]);
    expect(legsOf(indices(6), 5)).toEqual([
      [0, 1, 2, 3, 4],
      [4, 5],
    ]);
    expect(legsOf(indices(9), 5)).toEqual([
      [0, 1, 2, 3, 4],
      [4, 5, 6, 7, 8],
    ]);
    expect(legsOf(indices(12), 5)).toEqual([
      [0, 1, 2, 3, 4],
      [4, 5, 6, 7, 8],
      [8, 9, 10, 11],
    ]);
    const fifty = legsOf(indices(50), 5);
    expect(fifty).toHaveLength(13);
    fifty.slice(1).forEach((leg, index) => {
      expect(leg[0]).toBe(fifty[index]?.at(-1));
    });
  });

  it("makes a leg per segment at 2 points, and one leg when the plan takes them all", () => {
    expect(legsOf(indices(4), 2)).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(legsOf(indices(12), 50)).toEqual([indices(12)]);
  });
});

describe("chainCredits", () => {
  it("costs a credit a leg of up to 10 points", () => {
    expect([2, 5, 6, 12, 50].map((count) => chainCredits(count, 5))).toEqual([1, 1, 2, 3, 13]);
    expect(chainCredits(7, 2)).toBe(6);
  });

  it("costs a larger leg its points over 10, rounded up", () => {
    expect(chainCredits(30, 30)).toBe(3);
    expect(chainCredits(11, 11)).toBe(2);
    // Legs of 30 and 21 points.
    expect(chainCredits(50, 30)).toBe(6);
    expect(chainCredits(10, 50)).toBe(1);
  });
});

describe("planLimitOf", () => {
  it("reads the points per request the plan allows, however it is worded", () => {
    const faq =
      "Too many locations for Route Optimization API: 100, allowed: 80. Upgrade your subscription or contact us.";
    expect(planLimitOf(faq)).toBe(80);
    expect(planLimitOf("Too many points: allowed 5")).toBe(5);
    expect(planLimitOf("Too many points, a maximum of 5")).toBe(5);
    expect(planLimitOf("Points exceed your location limit of 5")).toBe(5);
  });

  it("is null without a number of 2 or more", () => {
    expect(planLimitOf("Too many points, allowed: 1")).toBeNull();
    expect(planLimitOf("Too many points")).toBeNull();
    expect(planLimitOf("")).toBeNull();
  });

  it("is null for a refusal that isn't of too many points, whatever number it names", () => {
    expect(planLimitOf("Cannot find point 2")).toBeNull();
    expect(planLimitOf("Point 3 is out of bounds, max 4 decimals")).toBeNull();
    expect(planLimitOf("Too many requests, limit 3 a second")).toBeNull();
  });
});

describe("isWholeLeg", () => {
  const whole = {
    distance: 1_000,
    time: 60_000,
    points: {
      type: "LineString",
      coordinates: [
        [15, 45],
        [15.1, 45],
      ],
    },
  };

  it("takes a line of two points or more with its distance and time", () => {
    expect(isWholeLeg(whole)).toBe(true);
  });

  it("refuses a leg missing its line, a point of it, its distance or its time", () => {
    expect(isWholeLeg({ ...whole, points: undefined })).toBe(false);
    expect(isWholeLeg({ ...whole, points: "encoded" })).toBe(false);
    expect(isWholeLeg({ ...whole, points: { coordinates: [[15, 45]] } })).toBe(false);
    expect(isWholeLeg({ ...whole, distance: undefined })).toBe(false);
    expect(isWholeLeg({ ...whole, time: Number.NaN })).toBe(false);
  });
});

describe("joinedPath", () => {
  // Two legs east along 45° N: 15.0 → 15.1 → 15.2, then 15.2 → 15.3 → 15.4.
  const leg = (from: number, extra: Record<string, unknown> = {}) => ({
    distance: 20_000,
    time: 1_000_000,
    points: {
      type: "LineString",
      coordinates: [0, 0.1, 0.2].map((step, index) => [from + step, 45, 100 + from * 10 + index]),
    },
    snapped_waypoints: {
      type: "LineString",
      coordinates: [
        [from, 45],
        [from + 0.2, 45],
      ],
    },
    details: {
      time: [[0, 2, 1_000_000]],
      distance: [[0, 2, 20_000]],
      country: [[0, 2, "HRV"]],
      street_ref: [[0, 2, "A1"]],
      road_environment: [[0, 2, "road"]],
    },
    instructions: [
      { sign: 0, interval: [0, 2] },
      { sign: 4, interval: [2, 2] },
    ],
    ...extra,
  });
  const first = leg(15);
  const second = leg(15.2);
  const joined = joinedPath([first, second]);
  const route = parseRoutes({ paths: [joined] }, 1)?.[0];

  it("keeps the point at the join once, altitude and all", () => {
    const coordinates = (joined.points as { coordinates: number[][] }).coordinates;
    expect(coordinates).toHaveLength(5);
    [15, 15.1, 15.2, 15.3, 15.4].forEach((lon, index) => {
      expect(coordinates[index]?.[0]).toBeCloseTo(lon, 9);
    });
    expect(coordinates[2]?.[2]).toBe(first.points.coordinates[2]?.[2]);
  });

  it("sums distance and time, so km and seconds run on past the join", () => {
    expect(joined).toMatchObject({ distance: 40_000, time: 2_000_000 });
    expect(route?.distanceKm).toBe(40);
    const points = route?.points ?? [];
    expect(points[2]).toMatchObject({ km: 20, seconds: 1000 });
    expect(points[3]).toMatchObject({ km: 30, seconds: 1500 });
    expect(points.at(-1)).toMatchObject({ km: 40, seconds: 2000 });
  });

  it("moves every detail on past the points before it", () => {
    const details = joined.details as Record<string, unknown[]>;
    for (const name of ["time", "distance", "country", "street_ref", "road_environment"]) {
      expect(details[name]?.map((entry) => (entry as unknown[]).slice(0, 2))).toEqual([
        [0, 2],
        [2, 4],
      ]);
    }
    expect(route?.countries).toEqual([{ code: "HR", fromKm: 0 }]);
    expect(route?.roads).toEqual([{ name: "A1", km: 40 }]);
  });

  it("reads a ferry ending at the join and one starting there as one crossing", () => {
    const ferry = (from: number) =>
      leg(from, {
        details: { ...first.details, road_environment: [[0, 2, "ferry"]] },
      });
    const [crossing] = parseRoutes({ paths: [joinedPath([ferry(15), ferry(15.2)])] }) ?? [];
    expect(crossing?.ferries).toEqual([{ fromKm: 0, toKm: 40 }]);
  });

  it("makes each leg's finish but the last a stop on the way, there at the join", () => {
    const signs = (joined.instructions as { sign: number; interval: number[] }[]).map(
      ({ sign, interval }) => [sign, interval[0]],
    );
    expect(signs).toEqual([
      [0, 0],
      [5, 2],
      [0, 2],
      [4, 4],
    ]);
    expect(route?.vias).toEqual([{ km: 20, seconds: 1000 }]);
  });

  it("keeps stops inside legs and at joins in order", () => {
    const withVia = (from: number) =>
      leg(from, {
        instructions: [
          { sign: 0, interval: [0, 1] },
          { sign: 5, interval: [1, 1] },
          { sign: 4, interval: [2, 2] },
        ],
      });
    const [through] = parseRoutes({ paths: [joinedPath([withVia(15), withVia(15.2)])] }, 3) ?? [];
    expect(through?.vias?.map((via) => via.km)).toEqual([10, 20, 30]);
  });

  it("keeps one snapped point per point asked, so the fallback works across a join", () => {
    const waypoints = (joined.snapped_waypoints as { coordinates: unknown[] }).coordinates;
    expect(waypoints).toHaveLength(3);
    const noInstructions = joinedPath([
      leg(15, { instructions: [] }),
      leg(15.2, { instructions: [] }),
    ]);
    expect(parseRoutes({ paths: [noInstructions] }, 1)?.[0]?.vias).toEqual([
      { km: 20, seconds: 1000 },
    ]);
  });

  it("gives back a single leg as it is", () => {
    expect(joinedPath([first])).toBe(first);
  });
});
