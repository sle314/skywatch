import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

// The production server's own calls to the routing and place services can't be intercepted, so
// the browser's calls to the app's /api/routes and /api/towns are answered here instead.

const routes = readFileSync(new URL("./fixtures/api-routes.json", import.meta.url), "utf8");

type Sample = { latitude: number; longitude: number };

/** The stretch of samples with no town near at all, so the stops show a km mark there. */
const EMPTY = new Set([18, 19, 20]);

/** "Town n" (5,000 people) on each sample but every fifth; and on every fourth sample with one
 * after it, "City n" (200,000) 40% of the way to that next one, between the samples, so only a
 * walk that places towns along the route, not on the samples, makes it a stop. */
const candidatesFor = (samples: Sample[]) =>
  samples.map((sample, index) => {
    if (EMPTY.has(index)) return [];
    const towns = [];
    if (index % 5 !== 4) {
      towns.push({
        id: `town-${index}`,
        name: `Town ${index + 1}`,
        kind: "town",
        population: 5_000,
        ...sample,
      });
    }
    const next = samples[index + 1];
    if (index % 4 === 3 && next) {
      towns.push({
        id: `city-${index}`,
        name: `City ${index + 1}`,
        kind: "city",
        population: 200_000,
        latitude: sample.latitude + 0.4 * (next.latitude - sample.latitude),
        longitude: sample.longitude + 0.4 * (next.longitude - sample.longitude),
      });
    }
    return towns;
  });

export async function fakeRouteApi(
  page: Page,
  { routesError = null as string | null, failTownsOnce = false } = {},
) {
  const calls = { routes: 0, towns: 0 };
  let townsFailed = false;
  await page.route("**/api/routes", (route) => {
    calls.routes++;
    if (routesError) {
      return route.fulfill({ status: 503, json: { ok: false, error: routesError } });
    }
    return route.fulfill({ contentType: "application/json", body: routes });
  });
  await page.route("**/api/towns", (route) => {
    calls.towns++;
    if (failTownsOnce && !townsFailed) {
      townsFailed = true;
      return route.fulfill({ status: 502, json: { ok: false, error: "unavailable" } });
    }
    const { samples } = route.request().postDataJSON() as { samples: Sample[] };
    const candidates = candidatesFor(samples);
    return route.fulfill({ json: { ok: true, candidates, source: "geonames" } });
  });
  return calls;
}
