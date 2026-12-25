import "server-only";
import type { Env, PlaceFinder } from "@/routing/provider";
import {
  nearestTowns,
  OVERPASS_URLS,
  parseTowns,
  QUERY_MAX_SAMPLES,
  QUERY_TIMEOUT_S,
  townsQuery,
  USER_AGENT,
} from "@/routing/providers/overpass.helpers";
import type { Town, TownsResult } from "@/routing/types";
import { errorMessage } from "@/shared/error-message";

const TIMEOUT_MS = (QUERY_TIMEOUT_S + 5) * 1000;
const RETRY_AFTER_MS = 2000;
/** Overpass turns a query away with these when it is busy; worth one more try, never more (its
 * fair-use rules). A query that ran out of time isn't retried: it would only run out again. */
const BUSY = new Set([429, 502, 503]);

type Answer = { towns: Town[] } | { busy: boolean };

async function ask(query: string, url: string): Promise<Answer> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) {
      console.warn("towns_request_failed", { provider: "overpass", status: response.status });
      return { busy: BUSY.has(response.status) };
    }
    const towns = parseTowns(await response.json());
    if (towns) return { towns };
    console.warn("towns_parse_failed", { provider: "overpass" });
    return { busy: false };
  } catch (error) {
    console.warn("towns_request_failed", {
      provider: "overpass",
      error: errorMessage(error),
    });
    return { busy: false };
  }
}

/** OpenStreetMap's Overpass API: free, no key, fair use. `OVERPASS_URL` may name other
 * instances, comma-separated. */
export function overpass(
  env: Env,
  wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
): PlaceFinder {
  const named = (env.OVERPASS_URL ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  const urls = named.length > 0 ? named : OVERPASS_URLS;
  return {
    async nearestTowns(samples, radiusKm): Promise<TownsResult> {
      if (samples.length === 0) return { ok: true, candidates: [], source: "openstreetmap" };
      if (samples.length > QUERY_MAX_SAMPLES) {
        console.warn("towns_too_many_samples", { provider: "overpass", samples: samples.length });
        return { ok: false, error: "badInput" };
      }
      const query = townsQuery(samples, radiusKm);
      const [first = "", second = first] = urls;
      let answer = await ask(query, first);
      if ("busy" in answer && answer.busy) {
        await wait(RETRY_AFTER_MS);
        answer = await ask(query, second);
      }
      if ("busy" in answer) return { ok: false, error: "unavailable" };
      const candidates = nearestTowns(samples, answer.towns, radiusKm);
      return { ok: true, candidates, source: "openstreetmap" };
    },
  };
}
