import { haversineKm } from "@/routing/geometry";
import type { LatLon, Town } from "@/routing/types";
import { isRecord } from "@/shared/json";

// OpenStreetMap's Overpass API, asked for the cities and towns near points along a route, and
// its answer turned into the app's own towns.

/** Public instances, tried in order: a busy one hands the query to the next, once. */
export const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
/** Overpass asks clients to say who they are. */
export const USER_AGENT = "Skywatch route forecast";
/** Seconds Overpass may spend on the query before giving up. */
export const QUERY_TIMEOUT_S = 40;
/** The most samples one query may hold, a 5,000 km route at 25 km spacing: more boxes outgrow
 * the query's timeout, and splitting the query would stretch Overpass's fair use. */
export const QUERY_MAX_SAMPLES = 200;

/** A city counts as this much nearer than it is, so it wins over a town about as near. */
const CITY_PULL = 0.6;

const KM_PER_DEGREE = 111.32;
const fixed = (value: number) => value.toFixed(4);

/** West and east of the stretches of longitude a span covers, split where it crosses ±180°,
 * since an Overpass box can't wrap around. */
function longitudeSpans(west: number, east: number): [number, number][] {
  if (east - west >= 360) return [[-180, 180]];
  if (west < -180) {
    return [
      [west + 360, 180],
      [-180, east],
    ];
  }
  if (east > 180) {
    return [
      [west, 180],
      [-180, east - 360],
    ];
  }
  return [[west, east]];
}

/** South, west, north, east of the boxes reaching `radiusKm` from the point every way. */
function boxes(point: LatLon, radiusKm: number): string[] {
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLon =
    radiusKm / (KM_PER_DEGREE * Math.max(0.01, Math.cos((point.latitude * Math.PI) / 180)));
  const south = Math.max(-90, point.latitude - dLat);
  const north = Math.min(90, point.latitude + dLat);
  return longitudeSpans(point.longitude - dLon, point.longitude + dLon).map(([west, east]) =>
    [south, west, north, east].map(fixed).join(","),
  );
}

/** One query for every sample: the cities and towns in a box around each. Boxes rather than
 * `around`, which makes Overpass scan every node near the point and times out on long routes;
 * the distance is checked afterwards. */
export function townsQuery(samples: LatLon[], radiusKm: number): string {
  const clauses = samples.flatMap((sample) =>
    boxes(sample, radiusKm).map((box) => `node[place~"^(city|town)$"](${box});`),
  );
  return `[out:json][timeout:${QUERY_TIMEOUT_S}];(${clauses.join("")});out body;`;
}

/** The named cities and towns in an Overpass answer, English names first; null when it isn't
 * one. */
export function parseTowns(json: unknown): Town[] | null {
  if (!isRecord(json) || !Array.isArray(json.elements)) return null;
  return json.elements.flatMap((element: unknown): Town[] => {
    if (!isRecord(element) || !isRecord(element.tags)) return [];
    const { id, lat, lon, tags } = element;
    const name = tags["name:en"] ?? tags.name;
    const kind = tags.place;
    if (typeof id !== "number" || typeof lat !== "number" || typeof lon !== "number") return [];
    if (typeof name !== "string" || !name || (kind !== "city" && kind !== "town")) return [];
    return [{ id: `osm-${id}`, name, kind, latitude: lat, longitude: lon }];
  });
}

/** Each sample's nearest town within `radiusKm`, a city preferred when about as near. */
export function nearestTowns(samples: LatLon[], towns: Town[], radiusKm: number): (Town | null)[] {
  return samples.map((sample) => {
    let best: Town | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const town of towns) {
      const distance = haversineKm(sample, town);
      if (distance > radiusKm) continue;
      const score = town.kind === "city" ? distance * CITY_PULL : distance;
      if (score < bestScore) {
        best = town;
        bestScore = score;
      }
    }
    return best;
  });
}
