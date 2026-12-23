import { EARTH_RADIUS_KM, radians } from "@/routing/geometry";
import { CITY_POPULATION, townsNear } from "@/routing/town-size";
import type { LatLon, Town } from "@/routing/types";

// GeoNames' places of 5,000 people or more, bundled as a tab-separated file
// (scripts/towns-data.py writes it), and a grid over them for finding the towns near a point.

export interface Place extends Town {
  population: number;
}

const CELL_DEGREES = 0.5;
const LAT_CELLS = 180 / CELL_DEGREES;
const LON_CELLS = 360 / CELL_DEGREES;

/** The places in the bundled file: `id, name, country, latitude, longitude, population` per
 * line, `#` lines skipped. A malformed line is skipped rather than failing the whole file. */
export function parsePlaces(text: string): Place[] {
  return text.split("\n").flatMap((line): Place[] => {
    if (!line || line.startsWith("#")) return [];
    const [id, name, country, lat, lon, people] = line.split("\t");
    if (!id || !name || !lat || !lon || !people) return [];
    const latitude = Number(lat);
    const longitude = Number(lon);
    const population = Number(people);
    if (![latitude, longitude, population].every(Number.isFinite)) return [];
    const kind = population >= CITY_POPULATION ? "city" : "town";
    const place = { id: `geonames-${id}`, name, kind, latitude, longitude, population } as const;
    return [country && /^[A-Z]{2}$/.test(country) ? { ...place, countryCode: country } : place];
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
  for (let lat = fromLat; lat <= toLat; lat++) {
    for (let step = 0; step <= lonSpan; step++) {
      const cell = index.get(lat * LON_CELLS + ((fromLon + step) % LON_CELLS));
      if (cell) found.push(...cell);
    }
  }
  return found;
}

/** Each sample's best places within `radiusKm` (`townsNear`). */
export function nearestPlaces(index: PlaceIndex, samples: LatLon[], radiusKm: number): Town[][] {
  return samples.map((sample) =>
    townsNear(sample, placesAround(index, sample, radiusKm), radiusKm),
  );
}
