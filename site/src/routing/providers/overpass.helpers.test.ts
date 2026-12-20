import { describe, expect, it } from "vitest";
import fixture from "@/routing/fixtures/overpass-towns.json" with { type: "json" };
import { nearestTowns, parseTowns, townsQuery } from "@/routing/providers/overpass.helpers";
import type { Town } from "@/routing/types";

describe("townsQuery", () => {
  it("asks for the cities and towns in a box around every sample, in one query", () => {
    const query = townsQuery(
      [
        { latitude: 0, longitude: 15.9 },
        { latitude: 60, longitude: 10 },
      ],
      11.132,
    );
    expect(query).toBe(
      '[out:json][timeout:40];(node[place~"^(city|town)$"](-0.1000,15.8000,0.1000,16.0000);' +
        'node[place~"^(city|town)$"](59.9000,9.8000,60.1000,10.2000););out body;',
    );
  });

  it("splits a box across ±180° longitude and keeps it within the poles", () => {
    const clauses = (query: string) => query.match(/\(([-\d.,]+)\)/g);
    expect(clauses(townsQuery([{ latitude: 0, longitude: 179.95 }], 11.132))).toEqual([
      "(-0.1000,179.8500,0.1000,180.0000)",
      "(-0.1000,-180.0000,0.1000,-179.9500)",
    ]);
    expect(clauses(townsQuery([{ latitude: 0, longitude: -179.95 }], 11.132))).toEqual([
      "(-0.1000,179.9500,0.1000,180.0000)",
      "(-0.1000,-180.0000,0.1000,-179.8500)",
    ]);
    expect(clauses(townsQuery([{ latitude: 89.95, longitude: 0 }], 11.132))).toEqual([
      "(89.8500,-10.0000,90.0000,10.0000)",
    ]);
    expect(clauses(townsQuery([{ latitude: 89.95, longitude: 0 }], 222.64))).toEqual([
      "(87.9500,-180.0000,90.0000,180.0000)",
    ]);
  });
});

describe("parseTowns", () => {
  it("reads named cities and towns, English names first", () => {
    const towns = parseTowns(fixture) ?? [];
    expect(towns.map((town) => town.name)).toEqual(["Ljubljana", "Brežice", "Zaprešić", "Venice"]);
    expect(towns[0]).toEqual({
      id: "osm-240109189",
      name: "Ljubljana",
      kind: "city",
      latitude: 46.05,
      longitude: 14.5069,
      population: 295504,
    });
    expect(towns[1]).not.toHaveProperty("population");
  });

  it("reads a population only when it is a plain whole number", () => {
    const populations = ["6800", "6,800", "about 7000", "", 6800].map((population) => {
      const element = { id: 1, lat: 45, lon: 15, tags: { name: "X", place: "town", population } };
      return parseTowns({ elements: [element] })?.[0]?.population;
    });
    expect(populations).toEqual([6800, undefined, undefined, undefined, undefined]);
  });

  it("rejects answers that aren't Overpass results", () => {
    expect(parseTowns({ remark: "runtime error" })).toBeNull();
    expect(parseTowns({ elements: [{ id: 1, tags: { place: "village", name: "X" } }] })).toEqual(
      [],
    );
  });
});

describe("nearestTowns", () => {
  const town = (name: string, kind: Town["kind"], longitude: number): Town => ({
    id: name,
    name,
    kind,
    latitude: 45,
    longitude,
  });
  const sample = { latitude: 45, longitude: 15 };

  const names = (towns: Town[][]) => towns.map((near) => near.map((entry) => entry.name));

  it("lists the towns within the radius, nearest first, at most three, or none", () => {
    const towns = [
      town("Far", "town", 15.12),
      town("Near", "town", 15.05),
      town("Nearer", "town", 15.03),
      town("Nearest", "town", 15.01),
    ];
    expect(names(nearestTowns([sample], towns, 10))).toEqual([["Nearest", "Nearer", "Near"]]);
    expect(nearestTowns([sample], towns, 0.5)).toEqual([[]]);
  });

  it("keeps a big place 10 km off over three small ones nearer, by population or kind", () => {
    const small = [1, 2, 3].map((km) => ({
      ...town(`Small ${km}`, "town", 15 + km * 0.0127),
      population: 5_000,
    }));
    const essen = { ...town("Essen", "town", 15.127), population: 580_000 };
    expect(names(nearestTowns([sample], [...small, essen], 15))).toEqual([
      ["Essen", "Small 1", "Small 2"],
    ]);
    // A city with no population counts as 100,000.
    const city = town("City", "city", 15.127);
    expect(names(nearestTowns([sample], [...small, city], 15))[0]?.[0]).toBe("City");
  });
});
