import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoutePoint } from "@/routing/types";
import { loadRouteHeights } from "@/trip/graph/route-heights";

const points: RoutePoint[] = [0, 3, 6].map((km) => ({
  latitude: 45 + km / 100,
  longitude: 15,
  km,
  seconds: km * 36,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadRouteHeights", () => {
  it("asks Open-Meteo once per route and keeps the answer", async () => {
    const fetch = vi.fn(async () => Response.json({ elevation: [200, 900, 400] }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    const first = await loadRouteHeights(route);
    expect(first.ok && first.value.map((point) => point.altitude)).toEqual([200, 900, 400]);
    expect(await loadRouteHeights(route)).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps no answer missing some heights, so a retry asks again", async () => {
    const fetch = vi.fn(async () => Response.json({ elevation: [200, null, 400] }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    const first = await loadRouteHeights(route);
    expect(first.ok && first.value.map((point) => point.altitude)).toEqual([200, 300, 400]);
    await loadRouteHeights(route);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fails as unavailable and asks again on a retry", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    expect(await loadRouteHeights(route)).toEqual({ ok: false, error: "unavailable" });
    await loadRouteHeights(route);
    // Each load asks its one request twice before failing.
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
