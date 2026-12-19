import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRoutes, loadTowns } from "@/routing/route-api";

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
      Response.json({ ok: true, towns: [null], source: "geonames" }),
    );
    vi.stubGlobal("fetch", fetch);
    await loadTowns([zagreb], 15);
    await loadTowns([zagreb], 15);
    await loadTowns([zagreb], 10);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/towns");
  });
});
