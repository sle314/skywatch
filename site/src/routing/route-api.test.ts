import { afterEach, describe, expect, it, vi } from "vitest";
import { holdsRoutes, loadRoutes, loadTowns, peekRoutes, peekTowns } from "@/routing/route-api";

const zagreb = { latitude: 45.81, longitude: 15.98 };
const lisbon = { latitude: 38.72, longitude: -9.14 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadRoutes", () => {
  it("asks the app once per set of points", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true, routes: [] }));
    vi.stubGlobal("fetch", fetch);
    const points = [{ ...zagreb, name: "ignored" }, lisbon];
    expect(await loadRoutes(points)).toEqual({ ok: true, routes: [] });
    await loadRoutes([zagreb, lisbon]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [path, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/routes");
    expect(JSON.parse(String(init.body))).toEqual({ points: [zagreb, lisbon] });
  });

  it("reads a route answered without ferries as crossing none", async () => {
    const route = {
      id: "0",
      distanceKm: 1,
      durationSeconds: 60,
      points: [],
      roads: [],
      countries: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true, routes: [route] })),
    );
    const rome = { latitude: 41.9, longitude: 12.5 };
    expect(await loadRoutes([rome, lisbon])).toEqual({
      ok: true,
      routes: [{ ...route, ferries: [] }],
    });
  });

  it("reads an answer's one stop on the way, from a server before several, as a list", async () => {
    const route = {
      id: "0",
      distanceKm: 1,
      durationSeconds: 60,
      points: [],
      roads: [],
      countries: [],
      ferries: [],
      via: { km: 0.5, seconds: 30 },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true, routes: [route] })),
    );
    const { via, ...rest } = route;
    const oslo = { latitude: 59.91, longitude: 10.75 };
    expect(await loadRoutes([oslo, zagreb, lisbon])).toEqual({
      ok: true,
      routes: [{ ...rest, vias: [via] }],
    });
  });

  it("forgets failures, so a retry asks again", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ ok: false, error: "quotaExceeded" }, { status: 429 }),
    );
    vi.stubGlobal("fetch", fetch);
    const points = [lisbon, zagreb];
    expect(await loadRoutes(points)).toEqual({ ok: false, error: "quotaExceeded" });
    await loadRoutes(points);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("tells which points this page holds found routes for, once they are found", async () => {
    const madrid = { latitude: 40.42, longitude: -3.7 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true, routes: [] })),
    );
    expect(holdsRoutes([madrid, lisbon])).toBe(false);
    const answer = loadRoutes([madrid, lisbon]);
    expect(holdsRoutes([madrid, lisbon])).toBe(false);
    const result = await answer;
    expect(holdsRoutes([madrid, lisbon])).toBe(true);
    expect(holdsRoutes([lisbon, madrid])).toBe(false);
    // The same routes each time, so a view showing them at once never re-plans its stops.
    expect(result.ok && peekRoutes([madrid, lisbon])).toBe(result.ok && result.routes);
    expect(peekRoutes([lisbon, madrid])).toBeUndefined();
  });

  it("holds no routes for a search that failed", async () => {
    const paris = { latitude: 48.86, longitude: 2.35 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: false, error: "quotaExceeded" })),
    );
    await loadRoutes([paris, lisbon]);
    expect(holdsRoutes([paris, lisbon])).toBe(false);
  });

  it("says too many when the host's firewall refuses the search", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Too Many Requests</html>", { status: 429 })),
    );
    expect(await loadRoutes([lisbon, zagreb])).toEqual({ ok: false, error: "tooMany" });
  });

  it("is unavailable when the app can't be reached", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    expect(await loadRoutes([zagreb, zagreb])).toEqual({ ok: false, error: "unavailable" });
  });
});

describe("loadTowns", () => {
  it("asks once per samples and radius", async () => {
    const fetch = vi.fn(async (_path: string, _init?: RequestInit) =>
      Response.json({ ok: true, candidates: [[]], source: "geonames" }),
    );
    vi.stubGlobal("fetch", fetch);
    const first = await loadTowns([zagreb], 15);
    await loadTowns([zagreb], 15);
    await loadTowns([zagreb], 10);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(peekTowns([zagreb], 15)).toBe(first);
    expect(peekTowns([zagreb], 20)).toBeUndefined();
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/towns");
  });

  it("is unavailable, and asks again, when the answer has no candidates", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => Response.json({ ok: true, source: "geonames" }));
    vi.stubGlobal("fetch", fetch);
    expect(await loadTowns([lisbon], 15)).toEqual({ ok: false, error: "unavailable" });
    await loadTowns([lisbon], 15);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
