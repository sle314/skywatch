import { describe, expect, it } from "vitest";
import type { Route } from "@/routing/types";
import { distinctRoads } from "@/trip/stops/route-labels";

const route = (roads: [string, number][]): Route => ({
  id: "r",
  distanceKm: 1,
  durationSeconds: 1,
  points: [],
  roads: roads.map(([name, km]) => ({ name, km })),
  countries: [],
  ferries: [],
});

describe("distinctRoads", () => {
  const coast = route([
    ["A1", 300],
    ["A4", 400],
    ["A10", 250],
    ["A7", 600],
    ["local", 5],
  ]);
  const inland = route([
    ["A1", 300],
    ["A4", 400],
    ["A26", 200],
    ["A7", 600],
  ]);

  it("names the main roads not every other route takes, in driving order", () => {
    expect(distinctRoads([coast, inland], 0)).toEqual(["A10"]);
    expect(distinctRoads([coast, inland], 1)).toEqual(["A26"]);
  });

  it("names the longest main roads when the routes share them all, or there is one route", () => {
    expect(distinctRoads([inland], 0)).toEqual(["A1", "A4", "A7"]);
    expect(distinctRoads([inland, inland], 1)).toEqual(["A1", "A4", "A7"]);
  });

  it("names nothing without main roads", () => {
    expect(distinctRoads([route([["local", 5]])], 0)).toEqual([]);
    expect(distinctRoads([], 0)).toEqual([]);
  });
});
