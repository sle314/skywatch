import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "@/routing/fixtures/overpass-towns.json" with { type: "json" };
import { overpass } from "@/routing/providers/overpass";
import { OVERPASS_URLS, QUERY_MAX_SAMPLES, USER_AGENT } from "@/routing/providers/overpass.helpers";

const samples = [
  { latitude: 45.9, longitude: 15.6 },
  { latitude: 46.05, longitude: 14.51 },
  { latitude: 44, longitude: 10 },
];
const noWait = async () => {};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("overpass", () => {
  it("asks once, saying who asks, and answers each sample's nearest town", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(fixture));
    vi.stubGlobal("fetch", fetch);
    const result = await overpass({}, noWait).nearestTowns(samples, 15);
    expect(result.ok && result.candidates.map((towns) => towns[0]?.name ?? null)).toEqual([
      "Brežice",
      "Ljubljana",
      null,
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(OVERPASS_URLS[0]);
    expect(new Headers(init.headers).get("User-Agent")).toBe(USER_AGENT);
    expect(String(init.body)).toContain("data=");
  });

  it("refuses more samples than one query holds, asking nothing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const many = Array.from({ length: QUERY_MAX_SAMPLES + 1 }, () => ({
      latitude: 45,
      longitude: 15,
    }));
    expect(await overpass({}, noWait).nearestTowns(many, 15)).toEqual({
      ok: false,
      error: "badInput",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks nothing for no samples", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await overpass({}, noWait).nearestTowns([], 15)).toEqual({
      ok: true,
      candidates: [],
      source: "openstreetmap",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tries once more when busy, and no more", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const busy = vi.fn(async () => new Response("", { status: 429 }));
    vi.stubGlobal("fetch", busy);
    expect(await overpass({}, noWait).nearestTowns(samples, 15)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(busy).toHaveBeenCalledTimes(2);

    const recovering = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(Response.json(fixture));
    vi.stubGlobal("fetch", recovering);
    const result = await overpass({}, noWait).nearestTowns(samples, 15);
    expect(result.ok).toBe(true);
    // The second try goes to the next instance.
    expect(recovering.mock.calls.map((call) => call[0])).toEqual(OVERPASS_URLS);
  });

  it("doesn't retry a query that ran out of time", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("", { status: 504 }));
    vi.stubGlobal("fetch", fetch);
    expect((await overpass({}, noWait).nearestTowns(samples, 15)).ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("doesn't retry an answer it can't read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(async () => Response.json({ remark: "error" }));
    vi.stubGlobal("fetch", fetch);
    expect((await overpass({}, noWait).nearestTowns(samples, 15)).ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("uses the instances named, and one alone for both tries", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response("", { status: 429 }),
    );
    vi.stubGlobal("fetch", fetch);
    await overpass({ OVERPASS_URL: "https://a.example/api" }, noWait).nearestTowns(samples, 15);
    expect(fetch.mock.calls.map((call) => call[0])).toEqual([
      "https://a.example/api",
      "https://a.example/api",
    ]);
  });
});
