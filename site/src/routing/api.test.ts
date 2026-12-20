import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postRoutes } from "@/app/api/routes/route";
import { POST as postTowns } from "@/app/api/towns/route";
import { ROUTE_SEARCH_LIMIT, TOWNS_LOOKUP_LIMIT } from "@/routing/api.helpers";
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
});

describe("POST /api/towns", () => {
  it("answers each sample's towns from the bundled list, asking no service", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await postTowns(post({ samples: [ljubljana], radiusKm: 15 }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.candidates[0][0].name).toBe("Ljubljana");
    // Pages still running the script from before candidates read the best town alone.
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
