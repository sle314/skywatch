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
    });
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

  it("picks the nearest town within the radius, or none", () => {
    const towns = [town("Far", "town", 15.12), town("Near", "town", 15.05)];
    expect(nearestTowns([sample], towns, 10)[0]?.name).toBe("Near");
    expect(nearestTowns([sample], towns, 2)).toEqual([null]);
  });

  it("prefers a city about as near as a town", () => {
    const towns = [town("Town", "town", 15.05), town("City", "city", 15.07)];
    expect(nearestTowns([sample], towns, 10)[0]?.name).toBe("City");
    const farCity = [town("Town", "town", 15.02), town("City", "city", 15.1)];
    expect(nearestTowns([sample], farCity, 10)[0]?.name).toBe("Town");
  });
});
