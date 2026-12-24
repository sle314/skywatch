import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

// The production server's own calls to the routing and place services can't be intercepted, so
// the browser's calls to the app's /api/routes and /api/towns are answered here instead.

const routes = readFileSync(new URL("./fixtures/api-routes.json", import.meta.url), "utf8");
const tile = readFileSync(new URL("./fixtures/tile.png", import.meta.url));

/** OpenStreetMap's tile server, and the subdomains it used to have, so no test reaches it. */
export const TILE_HOST = /^https:\/\/([a-z]\.)?tile\.openstreetmap\.org\//;

type Sample = { latitude: number; longitude: number };
type FakePoint = Sample & { km: number; seconds: number };
type FakeRoute = { points: FakePoint[]; vias?: { km: number; seconds: number }[] };

/** The answer through places to pass: the first route alone, as a router gives no alternatives
 * through them, with place `i` of `n` on the point `(i + 1) / (n + 1)` of the way along, moved
 * onto it, so the places sit on the route in order wherever they really are. */
function throughVias(vias: Sample[]) {
  const [first] = (JSON.parse(routes) as { routes: FakeRoute[] }).routes;
  if (!first) return { ok: false, error: "unavailable" };
  const last = first.points.length - 1;
  const points = [...first.points];
  const reached = vias.map((via, index) => {
    const at = Math.round(((index + 1) / (vias.length + 1)) * last);
    const point = points[at] ?? points[0];
    if (!point) return { km: 0, seconds: 0 };
    points[at] = { ...point, latitude: via.latitude, longitude: via.longitude };
    return { km: point.km, seconds: point.seconds };
  });
  return { ok: true, routes: [{ ...first, points, vias: reached }] };
}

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
  const calls = { routes: 0, towns: 0, bodies: [] as Sample[][] };
  let townsFailed = false;
  await page.route("**/api/routes", (route) => {
    calls.routes++;
    const { points } = route.request().postDataJSON() as { points: Sample[] };
    calls.bodies.push(points);
    if (routesError) {
      return route.fulfill({ status: 503, json: { ok: false, error: routesError } });
    }
    if (points.length > 2) return route.fulfill({ json: throughVias(points.slice(1, -1)) });
    return route.fulfill({ contentType: "application/json", body: routes });
  });
  await page.route(TILE_HOST, (route) => route.fulfill({ contentType: "image/png", body: tile }));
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
