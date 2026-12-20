import { describe, expect, it } from "vitest";
import { EARTH_RADIUS_KM } from "@/routing/geometry";
import { pull, townPopulation, townsNear, townWorth } from "@/routing/town-size";
import type { Town } from "@/routing/types";

describe("pull", () => {
  it("grows by a quarter for every tenfold population", () => {
    expect(pull(5_000)).toBe(1);
    expect(pull(1_000)).toBe(1);
    expect(pull(50_000)).toBeCloseTo(1.25);
    expect(pull(500_000)).toBeCloseTo(1.5);
  });
});

describe("townPopulation", () => {
  it("takes the data's population, else a typical one for the kind", () => {
    expect(townPopulation({ kind: "town", population: 20_000 })).toBe(20_000);
    expect(townPopulation({ kind: "town", population: 0 })).toBe(0);
    expect(townPopulation({ kind: "city" })).toBe(100_000);
    expect(townPopulation({ kind: "town" })).toBe(5_000);
  });
});

describe("townWorth", () => {
  it("takes half a point off at the edge of the radius", () => {
    expect(townWorth({ kind: "town", population: 5_000 }, 0, 15)).toBe(1);
    expect(townWorth({ kind: "town", population: 50_000 }, 15, 15)).toBeCloseTo(0.75);
    expect(townWorth({ kind: "city" }, 7.5, 15)).toBeCloseTo(pull(100_000) - 0.25);
  });
});

describe("townsNear", () => {
  const point = { latitude: 45, longitude: 15 };
  const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;
  const place = (name: string, population: number, northKm: number): Town => ({
    id: name,
    name,
    kind: population >= 100_000 ? "city" : "town",
    population,
    latitude: 45 + northKm / KM_PER_DEGREE,
    longitude: 15,
  });

  it("keeps the nearest town besides the best three, so big cities off the road can't crowd it out", () => {
    // Each city scores 1.5 − 0.5 × 10 / 12.5 = 1.1 against the town's 1.02.
    const cities = [-10, 10, 10.5].map((km) => place(`City ${km}`, 500_000, km));
    const onRoad = place("On the road", 6_000, 0);
    expect(townsNear(point, [onRoad, ...cities], 12.5).map((town) => town.name)).toEqual([
      "City -10",
      "City 10",
      "City 10.5",
      "On the road",
    ]);
  });

  it("adds none when the nearest is among the best", () => {
    const towns = [0, 1, 2, 3].map((km) => place(`${km}`, 5_000, km));
    expect(townsNear(point, towns, 12.5).map((town) => town.name)).toEqual(["0", "1", "2"]);
    expect(townsNear(point, towns, 0.5).map((town) => town.name)).toEqual(["0"]);
    expect(townsNear(point, [], 12.5)).toEqual([]);
  });
});
