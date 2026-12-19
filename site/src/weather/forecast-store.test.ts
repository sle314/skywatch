import { afterEach, describe, expect, it, vi } from "vitest";
import { FRESH_MS, loadForecast } from "@/weather/forecast-store";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadForecast", () => {
  it("shares one request per place while it is fresh, then asks again", async () => {
    const fetch = vi.fn(async () => Response.json(lisbon));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 1, longitude: 1 };
    const [first, second] = await Promise.all([loadForecast(place, 0), loadForecast(place, 1)]);
    expect(first.ok && second.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadForecast(place, FRESH_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("forgets a failure, so a retry asks again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    const place = { latitude: 2, longitude: 2 };
    expect(await loadForecast(place, 0)).toEqual({ ok: false, aborted: false });
    await loadForecast(place, 1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
