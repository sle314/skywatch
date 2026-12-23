import { afterEach, describe, expect, it, vi } from "vitest";
import { TOWNS_PER_SAMPLE } from "@/routing/api.helpers";
import graphhopperRoutes from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };
import graphhopperVias from "@/routing/fixtures/graphhopper-vias.json" with { type: "json" };
import overpassTowns from "@/routing/fixtures/overpass-towns.json" with { type: "json" };
import { PLACE_FINDERS, placeFinder, ROUTING_PROVIDERS, routingProvider } from "@/routing/provider";
import type { Route, Town, TownsSource } from "@/routing/types";

// Every registered provider needs a recorded answer here, so its output is checked against the
// app's own shapes.
const ROUTING_ANSWERS: Record<
  string,
  { env: Record<string, string>; answer: unknown; throughTwoVias: unknown }
> = {
  graphhopper: {
    env: { GRAPHHOPPER_API_KEY: "test" },
    answer: graphhopperRoutes,
    throughTwoVias: graphhopperVias,
  },
};
// GeoNames asks no service: its recorded answer is the town list bundled with the site.
// Each names its data's source, so the browser credits it under the stop list.
const PLACE_ANSWERS: Record<
  string,
  { env: Record<string, string>; answer: unknown; source: TownsSource }
> = {
  geonames: { env: {}, answer: null, source: "geonames" },
  overpass: { env: {}, answer: overpassTowns, source: "openstreetmap" },
};

const points = [
  { latitude: 45.8131, longitude: 15.9819 },
  { latitude: 46.0569, longitude: 14.5058 },
];
const throughTwo = [
  points[0],
  { latitude: 45.9, longitude: 15.5 },
  { latitude: 46, longitude: 14.9 },
  points[1],
].filter((point) => point !== undefined);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function expectRoute(route: Route, viaCount = 0) {
  expect(typeof route.id).toBe("string");
  expect(route.distanceKm).toBeGreaterThan(0);
  expect(route.durationSeconds).toBeGreaterThan(0);
  expect(route.points.length).toBeGreaterThanOrEqual(2);
  expect(route.points[0]).toMatchObject({ km: 0, seconds: 0 });
  route.points.forEach((point, index) => {
    expect(Math.abs(point.latitude)).toBeLessThanOrEqual(90);
    expect(Math.abs(point.longitude)).toBeLessThanOrEqual(180);
    const previous = route.points[index - 1];
    if (previous) {
      expect(point.km).toBeGreaterThanOrEqual(previous.km);
      expect(point.seconds).toBeGreaterThanOrEqual(previous.seconds);
    }
  });
  for (const road of route.roads)
    expect(road).toEqual({ name: expect.any(String), km: expect.any(Number) });
  for (const country of route.countries) expect(country.code).toMatch(/^[A-Z]{2}$/);
  if (route.vias) {
    expect(route.vias).toHaveLength(viaCount);
    const kms = route.vias.map((via) => via.km);
    expect(kms).toEqual(kms.toSorted((a, b) => a - b));
    for (const km of kms) expect(km).toBeLessThanOrEqual(route.points.at(-1)?.km ?? 0);
  }
  route.ferries.forEach((ferry, index) => {
    expect(ferry.fromKm).toBeLessThan(ferry.toKm);
    expect(ferry.fromKm).toBeGreaterThanOrEqual(route.ferries[index - 1]?.toKm ?? 0);
    expect(ferry.toKm).toBeLessThanOrEqual(route.points.at(-1)?.km ?? 0);
  });
}

function expectTown(town: Town) {
  const { population, countryCode, ...rest } = town;
  expect(rest).toEqual({
    id: expect.any(String),
    name: expect.any(String),
    kind: expect.stringMatching(/^(city|town)$/),
    latitude: expect.any(Number),
    longitude: expect.any(Number),
  });
  if (countryCode !== undefined) expect(countryCode).toMatch(/^[A-Z]{2}$/);
  if (population !== undefined) {
    expect(Number.isFinite(population)).toBe(true);
    expect(population).toBeGreaterThanOrEqual(0);
  }
}

describe("routing providers", () => {
  it.each(Object.keys(ROUTING_PROVIDERS))("%s answers the app's own routes", async (name) => {
    const recorded = ROUTING_ANSWERS[name];
    expect(recorded, `a recorded answer for ${name}`).toBeDefined();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(recorded?.answer)),
    );
    const { result } = await routingProvider({
      ...recorded?.env,
      ROUTING_PROVIDER: name,
    }).findRoutes({
      points,
      alternatives: 3,
    });
    expect(result.ok).toBe(true);
    // An empty answer would pass every check below without testing the adapter's reading.
    expect(result.ok && result.routes.length).toBeGreaterThan(0);
    for (const route of result.ok ? result.routes : []) expectRoute(route);
  });

  it.each(Object.keys(ROUTING_PROVIDERS))(
    "%s answers one route through every via",
    async (name) => {
      const recorded = ROUTING_ANSWERS[name];
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json(recorded?.throughTwoVias)),
      );
      const { result } = await routingProvider({
        ...recorded?.env,
        ROUTING_PROVIDER: name,
      }).findRoutes({
        points: throughTwo,
        alternatives: 3,
      });
      expect(result.ok && result.routes).toHaveLength(1);
      const [route] = result.ok ? result.routes : [];
      if (route) expectRoute(route, 2);
      expect(route?.vias).toHaveLength(2);
    },
  );

  it("defaults to GraphHopper and refuses an unknown provider", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await routingProvider({}).findRoutes({ points, alternatives: 3 })).result).toEqual({
      ok: false,
      error: "notConfigured",
    });
    expect(
      (await routingProvider({ ROUTING_PROVIDER: "nope" }).findRoutes({ points, alternatives: 3 }))
        .result,
    ).toEqual({ ok: false, error: "notConfigured" });
    expect(
      (
        await routingProvider({ ROUTING_PROVIDER: "constructor" }).findRoutes({
          points,
          alternatives: 3,
        })
      ).result,
    ).toEqual({ ok: false, error: "notConfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("place finders", () => {
  it.each(Object.keys(PLACE_FINDERS))("%s answers the app's own towns", async (name) => {
    const recorded = PLACE_ANSWERS[name];
    expect(recorded, `a recorded answer for ${name}`).toBeDefined();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(recorded?.answer)),
    );
    const result = await placeFinder({ ...recorded?.env, PLACE_FINDER: name }).nearestTowns(
      points,
      15,
    );
    expect(result.ok && result.candidates).toHaveLength(points.length);
    expect(result.ok && result.source).toBe(recorded?.source);
    expect(result.ok && result.candidates.some((towns) => towns.length > 0)).toBe(true);
    for (const towns of result.ok ? result.candidates : []) {
      expect(towns.length).toBeLessThanOrEqual(TOWNS_PER_SAMPLE + 1);
      towns.forEach(expectTown);
    }
  });

  it("defaults to GeoNames and falls back to it for an unknown name", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    for (const env of [{}, { PLACE_FINDER: "nope" }, { PLACE_FINDER: "toString" }]) {
      const result = await placeFinder(env).nearestTowns(points, 15);
      expect(result.ok && result.candidates.map((towns) => towns[0]?.name)).toEqual([
        "Zagreb",
        "Ljubljana",
      ]);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
