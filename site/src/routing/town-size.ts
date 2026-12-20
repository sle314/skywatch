import { TOWNS_PER_SAMPLE } from "@/routing/api.helpers";
import { haversineKm } from "@/routing/geometry";
import type { LatLon, Town } from "@/routing/types";

/** The smallest place the town data holds; a smaller one counts as this big. */
const MIN_POPULATION = 5_000;
/** A place this big or bigger is a city; the rest are towns. */
export const CITY_POPULATION = 100_000;

/**
 * How much a place's size counts for: 1 at 5,000 people, 1.25 at 50,000, 1.5 at 500,000, 1.75
 * at 5 million, so a bigger place wins over a smaller one about as good, not one far better
 * placed.
 */
export function pull(population: number): number {
  return 1 + Math.log10(Math.max(population, MIN_POPULATION) / MIN_POPULATION) / 4;
}

/** The town's population, or the least its kind holds when the data has none. */
export function townPopulation(town: Pick<Town, "kind" | "population">): number {
  return town.population ?? (town.kind === "city" ? CITY_POPULATION : MIN_POPULATION);
}

/** How good a stop a town `offKm` off the road is: its size's `pull`, less half the share of the
 * lookup radius it lies off. The server ranks the towns it finds by this, and the browser adds
 * how far each is from where a stop is due. */
export function townWorth(
  town: Pick<Town, "kind" | "population">,
  offKm: number,
  radiusKm: number,
): number {
  return pull(townPopulation(town)) - (0.5 * offKm) / radiusKm;
}

/** The towns within `radiusKm` of a point on the route, the best `TOWNS_PER_SAMPLE` first by
 * `townWorth`, so a big town 10 km off isn't cut for small ones nearer the road, then the nearest
 * if not among them, so big ones off the road don't crowd out a small one on it. */
export function townsNear<T extends Town>(
  point: LatLon,
  towns: Iterable<T>,
  radiusKm: number,
): T[] {
  type Ranked = { town: T; distance: number; score: number };
  const ranked: Ranked[] = [];
  let nearest: Ranked | undefined;
  for (const town of towns) {
    const distance = haversineKm(point, town);
    if (distance > radiusKm) continue;
    const entry = { town, distance, score: townWorth(town, distance, radiusKm) };
    ranked.push(entry);
    if (!nearest || distance < nearest.distance) nearest = entry;
  }
  const best = ranked.sort((a, b) => b.score - a.score).slice(0, TOWNS_PER_SAMPLE);
  if (nearest && !best.includes(nearest)) best.push(nearest);
  return best.map(({ town }) => town);
}
