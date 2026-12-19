import { describe, expect, it } from "vitest";
import {
  clientIp,
  crossSite,
  dailyBudget,
  MAX_TOWN_SAMPLES,
  rateLimiter,
  routesRequest,
  townsRequest,
} from "@/routing/api.helpers";

const zagreb = { latitude: 45.81, longitude: 15.98 };
const lisbon = { latitude: 38.72, longitude: -9.14 };

describe("routesRequest", () => {
  it("accepts two or three points", () => {
    expect(routesRequest({ points: [zagreb, lisbon] })).toEqual({ points: [zagreb, lisbon] });
    expect(routesRequest({ points: [zagreb, zagreb, lisbon] })?.points).toHaveLength(3);
  });

  it("rejects anything else", () => {
    expect(routesRequest({ points: [zagreb] })).toBeNull();
    expect(routesRequest({ points: [zagreb, zagreb, zagreb, lisbon] })).toBeNull();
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

describe("crossSite", () => {
  it("refuses other sites' pages only", () => {
    expect(crossSite(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(crossSite(new Headers({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(crossSite(new Headers())).toBe(false);
  });
});

describe("clientIp", () => {
  it("takes the real IP, else the first forwarded hop, else a shared name", () => {
    const ip = (headers: Record<string, string>) => clientIp(new Headers(headers));
    expect(ip({ "x-forwarded-for": "203.0.113.9, 10.0.0.1", "x-real-ip": "198.51.100.4" })).toBe(
      "198.51.100.4",
    );
    expect(ip({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })).toBe("203.0.113.9");
    expect(ip({})).toBe("unknown");
  });
});

describe("rateLimiter", () => {
  const HOUR = 3_600_000;

  it("allows each client the limit per window, and again once it has passed", () => {
    const limiter = rateLimiter({ limit: 2, windowMs: HOUR });
    expect([0, 1, 2].map((minute) => limiter.allow("a", minute * 60_000))).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.allow("b", 3 * 60_000)).toBe(true);
    expect(limiter.allow("a", HOUR - 1)).toBe(false);
    expect(limiter.allow("a", HOUR)).toBe(true);
  });

  it("forgets expired clients first, then the oldest, so memory stays bounded", () => {
    const limiter = rateLimiter({ limit: 1, windowMs: HOUR, maxClients: 2 });
    limiter.allow("a", 0);
    limiter.allow("b", HOUR / 2);
    limiter.allow("c", HOUR);
    expect(limiter.size).toBe(2);
    // "a" expired and was dropped; "b" is still counted.
    expect(limiter.allow("b", HOUR + 1)).toBe(false);
    limiter.allow("d", HOUR + 2);
    expect(limiter.size).toBe(2);
    // Full of live clients, the oldest, "b", made room.
    expect(limiter.allow("b", HOUR + 3)).toBe(true);
  });
});

describe("dailyBudget", () => {
  const DAY = 86_400_000;

  it("allows the limit per UTC day across all callers, and again from the next midnight", () => {
    const budget = dailyBudget(2);
    const evening = 20_000 * DAY + 20 * 3_600_000;
    expect([0, 1, 2].map((minute) => budget.allow(evening + minute * 60_000))).toEqual([
      true,
      true,
      false,
    ]);
    expect(budget.allow(20_001 * DAY - 1)).toBe(false);
    expect(budget.allow(20_001 * DAY)).toBe(true);
  });

  it("takes back a request handed back the same day, not one from the day before", () => {
    const budget = dailyBudget(1);
    expect(budget.allow(0)).toBe(true);
    budget.giveBack(0);
    expect(budget.allow(1)).toBe(true);
    expect(budget.allow(2)).toBe(false);
    budget.giveBack(DAY - 1);
    expect(budget.allow(DAY)).toBe(true);
    budget.giveBack(DAY - 1);
    expect(budget.allow(DAY + 1)).toBe(false);
  });
});
