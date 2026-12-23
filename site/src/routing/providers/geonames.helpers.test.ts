import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  indexPlaces,
  nearestPlaces,
  type Place,
  parsePlaces,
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
      countryCode: "HR",
      latitude: 45.814,
      longitude: 15.978,
      population: 663592,
    });
    expect(places[1]?.kind).toBe("town");
  });
});

describe("nearestPlaces", () => {
  const index = indexPlaces(parsePlaces(fixture));

  it("answers each sample's places within the radius, the best first, or none", () => {
    const towns = nearestPlaces(
      index,
      [
        { latitude: 45.9, longitude: 15.6 },
        { latitude: 46.05, longitude: 14.51 },
        { latitude: 44, longitude: 10 },
      ],
      15,
    );
    expect(towns.map((near) => near.map((town) => town.name))).toEqual([
      ["Brežice"],
      ["Ljubljana"],
      [],
    ]);
    expect(towns[1]?.[0]).toEqual({
      id: "geonames-3196359",
      name: "Ljubljana",
      kind: "city",
      countryCode: "SI",
      latitude: 46.051,
      longitude: 14.505,
      population: 272220,
    });
  });

  it("keeps to the radius", () => {
    expect(nearestPlaces(index, [{ latitude: 45.9, longitude: 15.6 }], 0.5)).toEqual([[]]);
  });

  it("keeps a city 10 km off over three small towns nearer the road", () => {
    const sample = { latitude: 51.45, longitude: 7 };
    // 0.01° of longitude is about 0.69 km here.
    const essen = place("Essen", 580_000, 51.45, 7.144);
    const small = [1, 2, 3].map((km) => place(`Small ${km}`, 5_000, 51.45, 7 + km * 0.0144));
    const [near] = nearestPlaces(indexPlaces([...small, essen]), [sample], 15);
    expect(near?.map((town) => town.name)).toEqual(["Essen", "Small 1", "Small 2"]);
  });

  it("answers the best three places when the nearest is among them", () => {
    const sample = { latitude: 45, longitude: 15 };
    const places = [1, 2, 3, 4].map((km) => place(`${km}`, 5_000, 45, 15 + km / 100));
    const [near] = nearestPlaces(indexPlaces(places), [sample], 15);
    expect(near?.map((town) => town.name)).toEqual(["1", "2", "3"]);
  });

  it("finds places across cell edges and the antimeridian", () => {
    const fiji = place("Over the line", 10_000, -16.5, -179.95);
    const towns = nearestPlaces(indexPlaces([fiji]), [{ latitude: -16.5, longitude: 179.95 }], 15);
    expect(towns[0]?.[0]?.name).toBe("Over the line");
    const edge = place("Edge", 10_000, 45.501, 15.501);
    expect(
      nearestPlaces(indexPlaces([edge]), [{ latitude: 45.499, longitude: 15.499 }], 5)[0]?.[0]
        ?.name,
    ).toBe("Edge");
  });

  it("reaches as far as it measures, past a cell edge", () => {
    // Due north, 24.997 km away, in the next half-degree band: a grid sized with a rounder
    // 111.32 km per degree would stop just short of it.
    const north = place("North", 10_000, 45.5001, 15);
    const sample = { latitude: 45.2753, longitude: 15 };
    expect(nearestPlaces(indexPlaces([north]), [sample], 25)[0]?.[0]?.name).toBe("North");
  });

  it("finds a place over the pole, however far east or west", () => {
    // About 89 km away, across the North Pole.
    const overThePole = place("Over the pole", 10_000, 89.8, 180);
    const sample = { latitude: 89.4, longitude: 0 };
    expect(nearestPlaces(indexPlaces([overThePole]), [sample], 100)[0]?.[0]?.name).toBe(
      "Over the pole",
    );
  });
});
