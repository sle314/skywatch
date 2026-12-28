import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoutePoint } from "@/routing/types";
import { memoryStorage, refusingStorage } from "@/shared/storage.fixture";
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

const reloaded = async () => (await import("@/trip/graph/route-heights")).loadRouteHeights;

describe("loadRouteHeights", () => {
  it("asks Open-Meteo once per route and keeps the answer", async () => {
    const fetch = vi.fn(async () => Response.json({ elevation: [200, 900, 400] }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    const first = await loadRouteHeights(route, undefined, null);
    expect(first.ok && first.value.map((point) => point.altitude)).toEqual([200, 900, 400]);
    expect(await loadRouteHeights(route, undefined, null)).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps no answer missing some heights, so a retry asks again", async () => {
    const fetch = vi.fn(async () => Response.json({ elevation: [200, null, 400] }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    const first = await loadRouteHeights(route, undefined, null);
    expect(first.ok && first.value.map((point) => point.altitude)).toEqual([200, 300, 400]);
    await loadRouteHeights(route, undefined, null);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fails as unavailable and asks again on a retry", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const route = [...points];
    expect(await loadRouteHeights(route, undefined, null)).toEqual({
      ok: false,
      error: "unavailable",
    });
    await loadRouteHeights(route, undefined, null);
    // Each load asks its one request twice before failing.
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("asks once per route across reloads, and still answers when storage refuses or is full", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => Response.json({ elevation: [200, 900, 400] }));
    vi.stubGlobal("fetch", fetch);
    const storage = memoryStorage();
    vi.resetModules();
    const first = await (await reloaded())([...points], undefined, storage);
    vi.resetModules();
    const again = await (await reloaded())([...points], undefined, storage);
    expect(again).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.resetModules();
    const refused = await (await reloaded())([...points], undefined, refusingStorage);
    expect(refused).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(2);
    // Using kept heights writes nothing, but keeping another route's into a full storage gives
    // them all up, leaving the room to the lists kept beside them.
    const full = { ...storage, setItem: refusingStorage.setItem };
    vi.resetModules();
    expect(await (await reloaded())([...points], undefined, full)).toEqual(first);
    expect(storage.items.size).toBe(1);
    const other = points.map((point) => ({ ...point, longitude: 16 }));
    vi.resetModules();
    await (await reloaded())(other, undefined, full);
    expect(storage.items.size).toBe(0);
  });
});
