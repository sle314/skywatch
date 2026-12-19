import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postRoutes } from "@/app/api/routes/route";
import { POST as postTowns } from "@/app/api/towns/route";
import {
  ROUTE_SEARCH_DAILY_BUDGET,
  ROUTE_SEARCH_LIMIT,
  TOWNS_LOOKUP_LIMIT,
} from "@/routing/api.helpers";
import graphhopperRoutes from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };

const zagreb = { latitude: 45.8131, longitude: 15.9819 };
const ljubljana = { latitude: 46.0569, longitude: 14.5058 };

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("POST /api/routes", () => {
  it("answers the configured provider's routes", async () => {
    vi.stubEnv("ROUTING_PROVIDER", "");
    vi.stubEnv("GRAPHHOPPER_API_KEY", "test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(graphhopperRoutes)),
    );
    const response = await postRoutes(post({ points: [zagreb, ljubljana] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.routes).toHaveLength(2);
    expect(JSON.stringify(body)).not.toContain("paths");
  });

  it("says routing isn't configured without a key", async () => {
    vi.stubEnv("GRAPHHOPPER_API_KEY", "");
    const response = await postRoutes(post({ points: [zagreb, ljubljana] }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "notConfigured" });
  });

  it("refuses malformed requests and other sites", async () => {
    expect((await postRoutes(post("not json"))).status).toBe(400);
    expect((await postRoutes(post({ points: [zagreb] }))).status).toBe(400);
    const crossSite = post({ points: [zagreb, ljubljana] }, { "Sec-Fetch-Site": "cross-site" });
    expect((await postRoutes(crossSite)).status).toBe(403);
  });

  it("limits how often one client may search", async () => {
    vi.stubEnv("GRAPHHOPPER_API_KEY", "");
    const from = (ip: string) => post({ points: [zagreb, ljubljana] }, { "x-forwarded-for": ip });
    for (let search = 0; search < ROUTE_SEARCH_LIMIT.searches; search++) {
      expect((await postRoutes(from("203.0.113.9"))).status).toBe(503);
    }
    const refused = await postRoutes(from("203.0.113.9"));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ ok: false, error: "tooMany" });
    expect((await postRoutes(from("198.51.100.4"))).status).toBe(503);
  });

  it("passes on a spent quota", async () => {
    vi.stubEnv("GRAPHHOPPER_API_KEY", "test");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ message: "limit" }, { status: 429 })),
    );
    const response = await postRoutes(post({ points: [zagreb, ljubljana] }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ ok: false, error: "quotaExceeded" });
  });

  describe("the day's budget", () => {
    const from = (client: string) =>
      post({ points: [zagreb, ljubljana] }, { "x-forwarded-for": client });
    // Each test on a day no other searched on, so the budget starts full.
    const onDay = (day: number, hour = 12) =>
      vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2040, 0, day, hour) });
    const answering = () => {
      vi.stubEnv("GRAPHHOPPER_API_KEY", "test");
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json(graphhopperRoutes)),
      );
    };
    const spend = async (prefix: string) => {
      for (let search = 0; search < ROUTE_SEARCH_DAILY_BUDGET; search++) {
        expect((await postRoutes(from(`${prefix}-${search}`))).status).toBe(200);
      }
    };

    it("stops all clients together once spent, until the next UTC day", async () => {
      answering();
      onDay(1, 23);
      await spend("a");
      const refused = await postRoutes(from("a-new"));
      expect(refused.status).toBe(429);
      expect(await refused.json()).toEqual({ ok: false, error: "quotaExceeded" });
      vi.setSystemTime(Date.UTC(2040, 0, 2));
      expect((await postRoutes(from("a-new"))).status).toBe(200);
    });

    it("counts no search that never reached the provider", async () => {
      vi.stubEnv("GRAPHHOPPER_API_KEY", "");
      onDay(3);
      for (let search = 0; search <= ROUTE_SEARCH_DAILY_BUDGET; search++) {
        expect((await postRoutes(from(`b-${search}`))).status).toBe(503);
      }
      answering();
      await spend("c");
    });

    it("counts no search the provider refused the key for", async () => {
      vi.stubEnv("GRAPHHOPPER_API_KEY", "test");
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("{}", { status: 401 })),
      );
      onDay(6);
      for (let search = 0; search <= ROUTE_SEARCH_DAILY_BUDGET; search++) {
        expect((await postRoutes(from(`e-${search}`))).status).toBe(503);
      }
      answering();
      await spend("f");
    });

    it("counts a search the provider failed to answer, as it may have cost credits", async () => {
      vi.stubEnv("GRAPHHOPPER_API_KEY", "test");
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("{}", { status: 502 })),
      );
      onDay(7);
      for (let search = 0; search < ROUTE_SEARCH_DAILY_BUDGET; search++) {
        expect((await postRoutes(from(`g-${search}`))).status).toBe(502);
      }
      answering();
      const refused = await postRoutes(from("g-new"));
      expect(await refused.json()).toEqual({ ok: false, error: "quotaExceeded" });
    });

    it("uses none of a client's own searches when it refuses one", async () => {
      answering();
      onDay(4, 23);
      await spend("d");
      vi.setSystemTime(Date.UTC(2040, 0, 4, 23, 30));
      for (let search = 0; search <= ROUTE_SEARCH_LIMIT.searches; search++) {
        expect((await postRoutes(from("d-late"))).status).toBe(429);
      }
      // Within the hour of those refusals, the client has all its own searches left.
      vi.setSystemTime(Date.UTC(2040, 0, 5, 0, 10));
      for (let search = 0; search < ROUTE_SEARCH_LIMIT.searches; search++) {
        expect((await postRoutes(from("d-late"))).status).toBe(200);
      }
    });
  });
});

describe("POST /api/towns", () => {
  it("answers each sample's nearest town from the bundled list, asking no service", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await postTowns(post({ samples: [ljubljana], radiusKm: 15 }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.towns[0].name).toBe("Ljubljana");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses malformed requests", async () => {
    expect((await postTowns(post({ samples: [ljubljana], radiusKm: 500 }))).status).toBe(400);
  });

  it("limits how often one client may look towns up", async () => {
    const from = (ip: string) => post({ samples: [], radiusKm: 15 }, { "x-forwarded-for": ip });
    for (let lookup = 0; lookup < TOWNS_LOOKUP_LIMIT.lookups; lookup++) {
      expect((await postTowns(from("203.0.113.9"))).status).toBe(200);
    }
    const refused = await postTowns(from("203.0.113.9"));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ ok: false, error: "tooMany" });
    expect((await postTowns(from("198.51.100.4"))).status).toBe(200);
  });
});
