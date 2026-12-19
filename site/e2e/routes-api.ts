import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

// The production server's own calls to the routing and place services can't be intercepted, so
// the browser's calls to the app's /api/routes and /api/towns are answered here instead.

const routes = readFileSync(new URL("./fixtures/api-routes.json", import.meta.url), "utf8");

export const zagreb = {
  id: "45.81444-15.97798",
  name: "Zagreb",
  country: "Croatia",
  latitude: 45.81444,
  longitude: 15.97798,
};

type Sample = { latitude: number; longitude: number };

/** Every fifth sample has no town near; the rest are named by their order. */
const townsFor = (samples: Sample[]) =>
  samples.map((sample, index) =>
    index % 5 === 4
      ? null
      : { id: `town-${index}`, name: `Town ${index + 1}`, kind: "town", ...sample },
  );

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
    return route.fulfill({ json: { ok: true, towns: townsFor(samples), source: "geonames" } });
  });
  return calls;
}
