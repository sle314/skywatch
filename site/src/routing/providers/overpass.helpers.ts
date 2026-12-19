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
/** Samples per query: a long route's boxes go in several queries, one after another, so no
 * single query outgrows the timeout. */
export const QUERY_MAX_SAMPLES = 200;

/** A city counts as this much nearer than it is, so it wins over a town about as near. */
const CITY_PULL = 0.6;

const KM_PER_DEGREE = 111.32;
const fixed = (value: number) => value.toFixed(4);

/** South, west, north, east of a box reaching `radiusKm` from the point every way. */
function box(point: LatLon, radiusKm: number): string {
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLon =
    radiusKm / (KM_PER_DEGREE * Math.max(0.01, Math.cos((point.latitude * Math.PI) / 180)));
  return [
    point.latitude - dLat,
    point.longitude - dLon,
    point.latitude + dLat,
    point.longitude + dLon,
  ]
    .map(fixed)
    .join(",");
}

/** One query for every sample: the cities and towns in a box around each. Boxes rather than
 * `around`, which makes Overpass scan every node near the point and times out on long routes;
 * the distance is checked afterwards. */
export function townsQuery(samples: LatLon[], radiusKm: number): string {
  const clauses = samples.map((sample) => `node[place~"^(city|town)$"](${box(sample, radiusKm)});`);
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

/** The list cut into runs of at most `size`, in order. */
export function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
    list.slice(index * size, (index + 1) * size),
  );
}
