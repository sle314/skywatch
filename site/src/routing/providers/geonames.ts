import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Env, PlaceFinder } from "@/routing/provider";
import {
  indexPlaces,
  nearestPlaces,
  type PlaceIndex,
  parsePlaces,
} from "@/routing/providers/geonames.helpers";
import type { TownsResult } from "@/routing/types";
import { errorMessage } from "@/shared/error-message";

/** Relative to the site's root, where the server runs; next.config.ts traces it into the
 * deployment. */
export const TOWNS_FILE = path.join(process.cwd(), "src/routing/data/towns.tsv");

const indexes = new Map<string, Promise<PlaceIndex>>();

/** Read and index the file once per server instance; a failed read is tried again next time. */
function placeIndex(file: string): Promise<PlaceIndex> {
  let loading = indexes.get(file);
  if (!loading) {
    loading = readFile(file, "utf8").then((text) => indexPlaces(parsePlaces(text)));
    loading.catch(() => indexes.delete(file));
    indexes.set(file, loading);
  }
  return loading;
}

/** GeoNames' places of 5,000 people or more, from a file bundled with the site: no service to
 * call, no key, no limits. */
export function geoNames(_env: Env, file = TOWNS_FILE): PlaceFinder {
  return {
    async nearestTowns(samples, radiusKm): Promise<TownsResult> {
      if (samples.length === 0) return { ok: true, candidates: [], source: "geonames" };
      let index: PlaceIndex;
      try {
        index = await placeIndex(file);
      } catch (error) {
        console.error("towns_file_unreadable", {
          provider: "geonames",
          error: errorMessage(error),
        });
        return { ok: false, error: "unavailable" };
      }
      const candidates = nearestPlaces(index, samples, radiusKm);
      return { ok: true, candidates, source: "geonames" };
    },
  };
}
