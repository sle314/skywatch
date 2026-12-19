import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };
import { graphHopper } from "@/routing/providers/graphhopper";

const points = [
  { latitude: 45.8131, longitude: 15.9819 },
  { latitude: 46.0569, longitude: 14.5058 },
];

function fakeFetch(status: number, body: unknown) {
  const fetch = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("graphHopper", () => {
  it("posts the request with the key and answers routes", async () => {
    const fetch = fakeFetch(200, fixture);
    const result = await graphHopper({ GRAPHHOPPER_API_KEY: "test-key" }).findRoutes({
      points,
      alternatives: 3,
    });
    expect(result.ok && result.routes).toHaveLength(2);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).searchParams.get("key")).toBe("test-key");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body)).profile).toBe("car");
  });

  it("is not configured without a key, and asks nothing", async () => {
    const fetch = fakeFetch(200, fixture);
    const result = await graphHopper({}).findRoutes({ points, alternatives: 3 });
    expect(result).toEqual({ ok: false, error: "notConfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [400, "badInput"],
    [401, "notConfigured"],
    [429, "quotaExceeded"],
    [500, "unavailable"],
  ] as const)("turns status %i into %s, never logging the key", async (status, error) => {
    fakeFetch(status, { message: "nope" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await graphHopper({ GRAPHHOPPER_API_KEY: "secret" }).findRoutes({
      points,
      alternatives: 3,
    });
    expect(result).toEqual({ ok: false, error });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret");
  });

  it("is unavailable when the network fails or the answer is malformed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const provider = graphHopper({ GRAPHHOPPER_API_KEY: "k" });
    expect(await provider.findRoutes({ points, alternatives: 3 })).toEqual({
      ok: false,
      error: "unavailable",
    });
    fakeFetch(200, { paths: "no" });
    expect(await provider.findRoutes({ points, alternatives: 3 })).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});
