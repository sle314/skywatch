import { EARTH_RADIUS_KM, haversineKm, radians } from "@/routing/geometry";
import type { LatLon, Town } from "@/routing/types";

// GeoNames' places of 5,000 people or more, bundled as a tab-separated file
// (scripts/towns-data.py writes it), and a grid over them for finding the towns near a point.

export interface Place extends Town {
  population: number;
}

/** A place this big or bigger is a city; the rest are towns. */
const CITY_POPULATION = 100_000;
/** GeoNames' cutoff for the file; the few smaller places in it, mostly seats, count as this big. */
const MIN_POPULATION = 5_000;
const CELL_DEGREES = 0.5;
const LAT_CELLS = 180 / CELL_DEGREES;
const LON_CELLS = 360 / CELL_DEGREES;

/** The places in the bundled file: `id, name, country, latitude, longitude, population` per
 * line, `#` lines skipped. A malformed line is skipped rather than failing the whole file. */
export function parsePlaces(text: string): Place[] {
  return text.split("\n").flatMap((line): Place[] => {
    if (!line || line.startsWith("#")) return [];
    const [id, name, , lat, lon, people] = line.split("\t");
    if (!id || !name || !lat || !lon || !people) return [];
    const latitude = Number(lat);
    const longitude = Number(lon);
    const population = Number(people);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    if (!Number.isFinite(population)) return [];
    const kind = population >= CITY_POPULATION ? "city" : "town";
    return [{ id: `geonames-${id}`, name, kind, latitude, longitude, population }];
  });
}

const latCell = (latitude: number) =>
  Math.min(LAT_CELLS - 1, Math.max(0, Math.floor((latitude + 90) / CELL_DEGREES)));
const lonCell = (longitude: number) =>
  ((Math.floor((longitude + 180) / CELL_DEGREES) % LON_CELLS) + LON_CELLS) % LON_CELLS;

/** Places by the half-degree cell they lie in, so a lookup only measures the few nearby. */
export type PlaceIndex = Map<number, Place[]>;

export function indexPlaces(places: Place[]): PlaceIndex {
  const index: PlaceIndex = new Map();
  for (const place of places) {
    const key = latCell(place.latitude) * LON_CELLS + lonCell(place.longitude);
    const cell = index.get(key);
    if (cell) cell.push(place);
    else index.set(key, [place]);
  }
  return index;
}

const degrees = (angle: number) => (angle * 180) / Math.PI;

/** How far east and west, in degrees, a circle of radius `reach` radians around `latitude` goes. */
function longitudeReach(latitude: number, reach: number): number {
  // A circle that reaches a pole spans every longitude.
  if (Math.abs(latitude) + degrees(reach) >= 90) return 180;
  // Just short of the pole, rounding can push the ratio past 1, where asin answers NaN.
  return degrees(Math.asin(Math.min(1, Math.sin(reach) / Math.cos(radians(latitude)))));
}

/** The places in every cell a circle of `radiusKm` around the point may reach. */
function placesAround(index: PlaceIndex, point: LatLon, radiusKm: number): Place[] {
  const reach = radiusKm / EARTH_RADIUS_KM;
  const dLat = degrees(reach);
  const dLon = longitudeReach(point.latitude, reach);
  const fromLat = latCell(point.latitude - dLat);
  const toLat = latCell(point.latitude + dLat);
  // One cell spare, so rounding at either edge never drops a cell.
  const lonSpan = Math.min(LON_CELLS - 1, Math.ceil((2 * dLon) / CELL_DEGREES) + 1);
  const fromLon = lonCell(point.longitude - dLon);
  const found: Place[] = [];
  for (let lat = fromLat; lat <= toLat; lat++)
    for (let step = 0; step <= lonSpan; step++) {
      const cell = index.get(lat * LON_CELLS + ((fromLon + step) % LON_CELLS));
      if (cell) found.push(...cell);
    }
  return found;
}

/**
 * How much nearer a place counts than it is, so a bigger place wins over a smaller one about as
 * near: 1 at 5,000 people, 1.5 at 50,000, 2 at 500,000, 2.5 at 5 million. A city of 500,000 10 km
 * away ties a town of 5,000 5 km away.
 */
export function pull(population: number): number {
  return 1 + Math.log10(Math.max(population, MIN_POPULATION) / MIN_POPULATION) / 2;
}

/** Each sample's nearest place within `radiusKm`, weighed by `pull`; null when none is that
 * near. */
export function nearestPlaces(
  index: PlaceIndex,
  samples: LatLon[],
  radiusKm: number,
): (Town | null)[] {
  return samples.map((sample) => {
    let best: Place | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const place of placesAround(index, sample, radiusKm)) {
      const distance = haversineKm(sample, place);
      if (distance > radiusKm) continue;
      const score = distance / pull(place.population);
      if (score < bestScore) {
        best = place;
        bestScore = score;
      }
    }
    if (!best) return null;
    const { id, name, kind, latitude, longitude } = best;
    return { id, name, kind, latitude, longitude };
  });
}
