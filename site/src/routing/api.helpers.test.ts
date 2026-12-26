import { describe, expect, it } from "vitest";
import {
  isRoutingAnswer,
  isTownsAnswer,
  MAX_ROUTE_POINTS,
  MAX_TOWN_SAMPLES,
  routesRequest,
  townsRequest,
} from "@/routing/api.helpers";

const zagreb = { latitude: 45.81, longitude: 15.98 };
const lisbon = { latitude: 38.72, longitude: -9.14 };

describe("routesRequest", () => {
  const many = (count: number) => Array.from({ length: count }, () => zagreb);

  it("accepts from two points to the most a search may pass", () => {
    expect(routesRequest({ points: [zagreb, lisbon] })).toEqual({ points: [zagreb, lisbon] });
    expect(routesRequest({ points: [zagreb, zagreb, lisbon] })?.points).toHaveLength(3);
    expect(routesRequest({ points: many(MAX_ROUTE_POINTS) })?.points).toHaveLength(50);
  });

  it("rejects anything else", () => {
    expect(routesRequest({ points: [zagreb] })).toBeNull();
    expect(routesRequest({ points: many(MAX_ROUTE_POINTS + 1) })).toBeNull();
    expect(routesRequest({ points: [zagreb, { latitude: 91, longitude: 0 }] })).toBeNull();
    expect(routesRequest({ points: [zagreb, { latitude: "1", longitude: 0 }] })).toBeNull();
    expect(routesRequest(null)).toBeNull();
  });
});

describe("townsRequest", () => {
  it("accepts samples and a radius", () => {
    expect(townsRequest({ samples: [zagreb], radiusKm: 15 })).toEqual({
      samples: [zagreb],
      radiusKm: 15,
    });
  });

  it("rejects too many samples or a radius out of range", () => {
    const many = Array.from({ length: MAX_TOWN_SAMPLES + 1 }, () => zagreb);
    expect(townsRequest({ samples: many, radiusKm: 15 })).toBeNull();
    expect(townsRequest({ samples: [zagreb], radiusKm: 0 })).toBeNull();
    expect(townsRequest({ samples: [zagreb], radiusKm: 100 })).toBeNull();
    expect(townsRequest({ samples: [zagreb] })).toBeNull();
  });
});

describe("answer shapes", () => {
  const route = {
    id: "r",
    distanceKm: 1,
    durationSeconds: 60,
    points: [],
    roads: [],
    countries: [],
  };

  it("reads routes, towns and known errors", () => {
    expect(isRoutingAnswer({ ok: true, routes: [route] })).toBe(true);
    expect(isTownsAnswer({ ok: true, candidates: [[]], source: "geonames" })).toBe(true);
    expect(isRoutingAnswer({ ok: false, error: "tooMany" })).toBe(true);
  });

  it("refuses anything else", () => {
    for (const json of [null, { ok: true, routes: [{ id: "r" }] }, { ok: false, error: "nope" }]) {
      expect(isRoutingAnswer(json)).toBe(false);
    }
    expect(isTownsAnswer({ ok: true, candidates: [1], source: "geonames" })).toBe(false);
  });
});
