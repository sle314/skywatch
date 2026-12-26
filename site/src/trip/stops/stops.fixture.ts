import { EARTH_RADIUS_KM, radians } from "@/routing/geometry";
import { townsNear } from "@/routing/town-size";
import type { RoutePoint, Town } from "@/routing/types";
import { type Stop, townRadiusKm } from "@/trip/stops/stops";
import type { City } from "@/weather/types";

export const countries = [
  { code: "HR", fromKm: 0 },
  { code: "SI", fromKm: 40 },
];

// A straight road due north at 100 km/h, so km along it are km on the map.
const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;

/** Where a point `km` north of the road's start and `eastKm` east of it lies. */
export const onMap = (km: number, eastKm = 0) => {
  const latitude = 45 + km / KM_PER_DEGREE;
  return { latitude, longitude: 15 + eastKm / (KM_PER_DEGREE * Math.cos(radians(latitude))) };
};

/** The road's point `km` along it, standing `at` km north on the map. */
export const road = (km: number, at = km): RoutePoint => ({ ...onMap(at), km, seconds: km * 36 });

/** A straight road of `lengthKm`, a point every km. */
export const straight = (lengthKm: number) =>
  Array.from({ length: lengthKm + 1 }, (_, km) => road(km));

/** A road through `corners` (each `[km north, km east]`), a point every km along its sides. */
export function polyline(corners: [number, number][]): RoutePoint[] {
  const points: RoutePoint[] = [];
  let km = 0;
  corners.slice(1).forEach(([north, east], side) => {
    const [fromNorth, fromEast] = corners[side] ?? [north, east];
    const sideKm = Math.hypot(north - fromNorth, east - fromEast);
    for (let step = 0; step < sideKm; step++) {
      const share = step / sideKm;
      points.push({
        ...onMap(fromNorth + (north - fromNorth) * share, fromEast + (east - fromEast) * share),
        km: km + step,
        seconds: (km + step) * 36,
      });
    }
    km += sideKm;
  });
  const [north, east] = corners.at(-1) ?? [0, 0];
  points.push({ ...onMap(north, east), km, seconds: km * 36 });
  return points;
}

export const city = (name: string, km: number): City => ({
  id: name,
  name,
  country: "",
  ...onMap(km),
});

export const placeAt = (name: string, km: number, population: number, eastKm = 0): Town => ({
  id: name,
  name,
  kind: population >= 100_000 ? "city" : "town",
  population,
  ...onMap(km, eastKm),
});

/** What a place finder answers for each sample between the ends. */
export const lookup = (samples: RoutePoint[], towns: Town[], spacingKm: number): Town[][] =>
  samples.slice(1, -1).map((sample) => townsNear(sample, towns, townRadiusKm(spacingKm)));

/** A day ending at every stop but the first and the last, as with stops an hour apart and half
 * an hour a day. */
export const everyStopBetween = (stops: unknown[]) =>
  stops.slice(1, -1).map((_, index) => index + 1);

/** A stop every hour of driving from Zagreb to Lisbon, `count` in all. */
export function hourlyStops(count: number): Stop[] {
  const kind = (index: number): Stop["kind"] =>
    index === 0 ? "start" : index === count - 1 ? "end" : "town";
  return Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    kind: kind(index),
    name: index === 0 ? "Zagreb" : index === count - 1 ? "Lisbon" : `Town ${index}`,
    countryCode: "HR",
    latitude: 0,
    longitude: 0,
    km: index * 100,
    seconds: index * 3600,
    altitude: null,
  }));
}
