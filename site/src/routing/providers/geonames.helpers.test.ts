import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  indexPlaces,
  nearestPlaces,
  type Place,
  parsePlaces,
  pull,
} from "@/routing/providers/geonames.helpers";

const fixture = readFileSync(
  new URL("../fixtures/geonames-towns.tsv", import.meta.url).pathname,
  "utf8",
);

const place = (name: string, population: number, latitude: number, longitude: number): Place => ({
  id: name,
  name,
  kind: population >= 100_000 ? "city" : "town",
  latitude,
  longitude,
  population,
});

describe("parsePlaces", () => {
  it("reads every well-formed line, a city from 100,000 people up", () => {
    const places = parsePlaces(fixture);
    expect(places.map((entry) => entry.name)).toEqual([
      "Zagreb",
      "Sesvete",
      "Velika Gorica",
      "Zaprešić",
      "Ljubljana",
      "Brežice",
    ]);
    expect(places[0]).toEqual({
      id: "geonames-3186886",
      name: "Zagreb",
      kind: "city",
      latitude: 45.814,
      longitude: 15.978,
      population: 663592,
    });
    expect(places[1]?.kind).toBe("town");
  });
});

describe("pull", () => {
  it("grows by a quarter for every tenfold population", () => {
    expect(pull(5_000)).toBe(1);
    expect(pull(1_000)).toBe(1);
    expect(pull(50_000)).toBeCloseTo(1.25);
    expect(pull(500_000)).toBeCloseTo(1.5);
  });
});

describe("nearestPlaces", () => {
  const index = indexPlaces(parsePlaces(fixture));

  it("answers each sample's nearest place within the radius, or null", () => {
    const towns = nearestPlaces(
      index,
      [
        { latitude: 45.9, longitude: 15.6 },
        { latitude: 46.05, longitude: 14.51 },
        { latitude: 44, longitude: 10 },
      ],
      15,
    );
    expect(towns.map((town) => town?.name ?? null)).toEqual(["Brežice", "Ljubljana", null]);
    expect(towns[1]).toEqual({
      id: "geonames-3196359",
      name: "Ljubljana",
      kind: "city",
      latitude: 46.051,
      longitude: 14.505,
    });
  });

  it("keeps to the radius", () => {
    expect(nearestPlaces(index, [{ latitude: 45.9, longitude: 15.6 }], 0.5)).toEqual([null]);
  });

  it("prefers a bigger place about as near, not one much farther", () => {
    const sample = { latitude: 45, longitude: 15 };
    // 0.01° of longitude is about 0.79 km here.
    const city = place("City", 500_000, 45, 15.06);
    const closeTown = place("Close town", 5_000, 45, 15.03);
    const nearTown = place("Near town", 5_000, 45, 15.05);
    expect(nearestPlaces(indexPlaces([city, nearTown]), [sample], 15)[0]?.name).toBe("City");
    expect(nearestPlaces(indexPlaces([city, closeTown]), [sample], 15)[0]?.name).toBe("Close town");
  });

  it("finds places across cell edges and the antimeridian", () => {
    const fiji = place("Over the line", 10_000, -16.5, -179.95);
    const towns = nearestPlaces(indexPlaces([fiji]), [{ latitude: -16.5, longitude: 179.95 }], 15);
    expect(towns[0]?.name).toBe("Over the line");
    const edge = place("Edge", 10_000, 45.501, 15.501);
    expect(
      nearestPlaces(indexPlaces([edge]), [{ latitude: 45.499, longitude: 15.499 }], 5)[0]?.name,
    ).toBe("Edge");
  });

  it("reaches as far as it measures, past a cell edge", () => {
    // Due north, 24.997 km away, in the next half-degree band: a grid sized with a rounder
    // 111.32 km per degree would stop just short of it.
    const north = place("North", 10_000, 45.5001, 15);
    const sample = { latitude: 45.2753, longitude: 15 };
    expect(nearestPlaces(indexPlaces([north]), [sample], 25)[0]?.name).toBe("North");
  });

  it("finds a place over the pole, however far east or west", () => {
    // About 89 km away, across the North Pole.
    const overThePole = place("Over the pole", 10_000, 89.8, 180);
    const sample = { latitude: 89.4, longitude: 0 };
    expect(nearestPlaces(indexPlaces([overThePole]), [sample], 100)[0]?.name).toBe("Over the pole");
  });
});
