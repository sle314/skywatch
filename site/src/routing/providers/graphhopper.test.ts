import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "@/routing/fixtures/graphhopper-routes.json" with { type: "json" };
import { graphHopper, type PlanLimits } from "@/routing/providers/graphhopper";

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("graphHopper", () => {
  it("posts the request with the key and answers routes", async () => {
    const fetch = fakeFetch(200, fixture);
    const { result } = await graphHopper({ GRAPHHOPPER_API_KEY: "test-key" }).findRoutes({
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
    const { result } = await graphHopper({}).findRoutes({ points, alternatives: 3 });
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
    const { result } = await graphHopper({ GRAPHHOPPER_API_KEY: "secret" }).findRoutes({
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
    expect((await provider.findRoutes({ points, alternatives: 3 })).result).toEqual({
      ok: false,
      error: "unavailable",
    });
    fakeFetch(200, { paths: "no" });
    expect((await provider.findRoutes({ points, alternatives: 3 })).result).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});

/** `count` points 0.1° apart east along 45° N. */
const along = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ latitude: 45, longitude: 15 + index / 10 }));

/** GraphHopper's answer for one leg, through exactly the points asked. */
function legPath(body: { points: number[][] }) {
  const last = body.points.length - 1;
  return {
    distance: last * 7_900,
    time: last * 300_000,
    points: { type: "LineString", coordinates: body.points },
    snapped_waypoints: { type: "LineString", coordinates: body.points },
    instructions: body.points.map((_, index) => ({
      sign: index === last ? 4 : index === 0 ? 0 : 5,
      interval: [index, index],
    })),
  };
}

const legAnswer = (body: { points: number[][] }) => Response.json({ paths: [legPath(body)] });

interface Asked {
  body: { points: number[][]; algorithm?: string };
  signal: AbortSignal;
  answer(response: Response): void;
  reject(error: unknown): void;
}

/** A fetch whose every request waits until the test answers it, or rejects when aborted. */
function heldFetch() {
  const asked: Asked[] = [];
  const fetch = vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((answer, reject) => {
        const signal = init.signal as AbortSignal;
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        asked.push({ body: JSON.parse(String(init.body)), signal, answer, reject });
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return asked;
}

/** A fetch answering every leg at once, or as `respond` says. */
function answeringFetch(respond = (body: { points: number[][] }) => legAnswer(body)) {
  const fetch = vi.fn(async (_url: string, init: RequestInit) =>
    respond(JSON.parse(String(init.body))),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const bodies = (fetch: ReturnType<typeof answeringFetch>) =>
  fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)));

/** Lets answers already given travel through the adapter. */
const settle = async () => {
  for (let tick = 0; tick < 20; tick += 1) await new Promise((done) => setImmediate(done));
};

const fresh = (): PlanLimits => ({ points: null });
const KEY = { GRAPHHOPPER_API_KEY: "k" };

describe("graphHopper through many points", () => {
  it("asks a leg at a time past the plan's points, without alternatives, for one route", async () => {
    const fetch = answeringFetch();
    const { result } = await graphHopper(KEY, fresh()).findRoutes({
      points: along(6),
      alternatives: 3,
    });
    const asked = bodies(fetch);
    expect(asked.map((body) => body.points.length)).toEqual([5, 2]);
    expect(asked[1]?.points[0]).toEqual(asked[0]?.points.at(-1));
    expect(asked.every((body) => body.algorithm === undefined)).toBe(true);
    expect(result.ok && result.routes).toHaveLength(1);
    const vias = result.ok ? (result.routes[0]?.vias ?? []) : [];
    expect(vias).toHaveLength(4);
    expect(vias.map((via) => via.km)).toEqual(vias.map((via) => via.km).toSorted((a, b) => a - b));
  });

  it("asks once with alternatives between two points", async () => {
    const fetch = answeringFetch(() => Response.json(fixture));
    await graphHopper(KEY, fresh()).findRoutes({ points: along(2), alternatives: 3 });
    expect(bodies(fetch).map((body) => body.algorithm)).toEqual(["alternative_route"]);
  });

  it("asks the first leg alone, then the next three at once, joined in leg order", async () => {
    const asked = heldFetch();
    const search = graphHopper(KEY, fresh()).findRoutes({ points: along(14), alternatives: 3 });
    await settle();
    expect(asked).toHaveLength(1);
    asked[0]?.answer(legAnswer(asked[0].body));
    await settle();
    expect(asked).toHaveLength(4);
    for (const leg of asked.slice(1).toReversed()) leg.answer(legAnswer(leg.body));
    const { result } = await search;
    const route = result.ok ? result.routes[0] : undefined;
    expect(route?.points.map((point) => point.longitude)).toEqual(
      along(14).map((point) => point.longitude),
    );
    expect(route?.vias).toHaveLength(12);
  });

  it.each([
    [429, "quotaExceeded"],
    [500, "unavailable"],
  ] as const)(
    "fails on a later leg's %i with %s, cancelling the legs in flight",
    async (status, error) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const asked = heldFetch();
      const search = graphHopper(KEY, fresh()).findRoutes({ points: along(14), alternatives: 3 });
      await settle();
      asked[0]?.answer(legAnswer(asked[0].body));
      await settle();
      asked[1]?.answer(Response.json({ message: "no" }, { status }));
      expect((await search).result).toEqual({ ok: false, error });
      expect(asked.slice(2).every((leg) => leg.signal.aborted)).toBe(true);
    },
  );

  it("is unavailable when a leg's path has no line, distance or time to stitch", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const broken of [{ points: undefined }, { distance: undefined }, { time: "soon" }]) {
      answeringFetch((body) =>
        body.points.length === 5
          ? legAnswer(body)
          : Response.json({ paths: [{ ...legPath(body), ...broken }] }),
      );
      const { result } = await graphHopper(KEY, fresh()).findRoutes({
        points: along(6),
        alternatives: 3,
      });
      expect(result).toEqual({ ok: false, error: "unavailable" });
    }
  });

  it("is unavailable when a leg times out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    answeringFetch((body) => {
      if (body.points.length === 5) return legAnswer(body);
      throw new DOMException("timed out", "TimeoutError");
    });
    const { result } = await graphHopper(KEY, fresh()).findRoutes({
      points: along(6),
      alternatives: 3,
    });
    expect(result).toEqual({ ok: false, error: "unavailable" });
  });

  it("answers the first failure in time, not the aborts it causes", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = heldFetch();
    const search = graphHopper(KEY, fresh()).findRoutes({ points: along(14), alternatives: 3 });
    await settle();
    asked[0]?.answer(legAnswer(asked[0].body));
    await settle();
    // Leg 3 is refused while leg 2 still waits; leg 2 then rejects with the abort.
    asked[2]?.answer(Response.json({ message: "quota" }, { status: 429 }));
    expect((await search).result).toEqual({ ok: false, error: "quotaExceeded" });
    expect(asked[1]?.signal.aborted).toBe(true);
  });

  it("gives up at the search's 50 s deadline, starting no leg after it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = heldFetch();
    const search = graphHopper(KEY, fresh()).findRoutes({ points: along(18), alternatives: 3 });
    await settle();
    asked[0]?.answer(legAnswer(asked[0].body));
    await settle();
    expect(asked).toHaveLength(4);
    vi.advanceTimersByTime(49_999);
    await settle();
    expect(asked.some((leg) => leg.signal.aborted)).toBe(false);
    vi.advanceTimersByTime(1);
    expect((await search).result).toEqual({ ok: false, error: "unavailable" });
    expect(asked.slice(1).every((leg) => leg.signal.aborted)).toBe(true);
    await settle();
    expect(asked).toHaveLength(4);
  });

  it("stops asking legs once the visitor leaves, cancelling those in flight", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = heldFetch();
    const visitor = new AbortController();
    const search = graphHopper(KEY, fresh()).findRoutes({
      points: along(18),
      alternatives: 3,
      signal: visitor.signal,
    });
    await settle();
    asked[0]?.answer(legAnswer(asked[0].body));
    await settle();
    expect(asked).toHaveLength(4);
    visitor.abort();
    expect((await search).result).toEqual({ ok: false, error: "unavailable" });
    expect(asked.slice(1).every((leg) => leg.signal.aborted)).toBe(true);
    await settle();
    expect(asked).toHaveLength(4);
  });

  it("retries once with the plan's smaller legs, then asks them from the start", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const limits = fresh();
    const fetch = answeringFetch((body) =>
      body.points.length > 4
        ? Response.json({ message: "Too many locations: 5, allowed: 4." }, { status: 400 })
        : legAnswer(body),
    );
    const provider = graphHopper(KEY, limits);
    expect(provider.credits(5)).toBe(1);
    const { result } = await provider.findRoutes({ points: along(6), alternatives: 3 });
    expect(result.ok && result.routes[0]?.vias).toHaveLength(4);
    expect(bodies(fetch).map((body) => body.points.length)).toEqual([5, 4, 3]);
    expect(warn).toHaveBeenCalledWith("routing_plan_limit_lower", {
      provider: "graphhopper",
      status: 400,
      allowed: 4,
      configured: 5,
    });
    fetch.mockClear();
    await provider.findRoutes({ points: along(6), alternatives: 3 });
    await graphHopper(KEY, limits).findRoutes({ points: along(6), alternatives: 3 });
    expect(bodies(fetch).map((body) => body.points.length)).toEqual([4, 3, 4, 3]);
    expect(provider.credits(5)).toBe(2);
  });

  it("reports every leg it asked at each size, when the retry fails partway", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = answeringFetch((body) =>
      body.points.length > 3
        ? Response.json({ message: "Too many points: 5, allowed: 3." }, { status: 400 })
        : Response.json({ message: "down" }, { status: 500 }),
    );
    const extras: number[] = [];
    const search = await graphHopper(KEY, fresh()).findRoutes({
      points: along(10),
      alternatives: 3,
      canSpend: async (extra) => extras.push(extra) > 0,
    });
    expect(search).toEqual({ result: { ok: false, error: "unavailable" }, spent: 2 });
    expect(bodies(fetch).map((body) => body.points.length)).toEqual([5, 3]);
    // Priced at 3 legs of 5, it spent 1 and asks for 5 legs of 3: 3 beyond the price.
    expect(extras).toEqual([3]);
  });

  it("answers tooMany without retrying when the budget refuses the smaller legs", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const limits = fresh();
    const fetch = answeringFetch((body) =>
      body.points.length > 4
        ? Response.json({ message: "Too many locations: 5, allowed: 4." }, { status: 400 })
        : legAnswer(body),
    );
    const search = await graphHopper(KEY, limits).findRoutes({
      points: along(6),
      alternatives: 3,
      canSpend: async () => false,
    });
    expect(search).toEqual({ result: { ok: false, error: "tooMany" }, spent: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(limits.points).toBeNull();
  });

  it("reports what a whole search spent, between two points or through legs", async () => {
    answeringFetch(() => Response.json(fixture));
    expect((await graphHopper(KEY, fresh()).findRoutes({ points, alternatives: 3 })).spent).toBe(2);
    answeringFetch();
    const canSpend = vi.fn(async () => true);
    const search = await graphHopper(KEY, fresh()).findRoutes({
      points: along(14),
      alternatives: 3,
      canSpend,
    });
    expect(search.spent).toBe(4);
    expect(canSpend).not.toHaveBeenCalled();
  });

  it("keeps the plan's number only once a retry with it goes through", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const limits = fresh();
    answeringFetch(() =>
      Response.json({ message: "Too many points: 5, allowed: 4." }, { status: 400 }),
    );
    const provider = graphHopper(KEY, limits);
    expect((await provider.findRoutes({ points: along(6), alternatives: 3 })).result).toEqual({
      ok: false,
      error: "badInput",
    });
    expect(limits.points).toBeNull();
    expect(provider.credits(5)).toBe(1);
  });

  it("retries with a search of its own, still within the first try's deadline", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = heldFetch();
    const search = graphHopper(KEY, fresh()).findRoutes({ points: along(6), alternatives: 3 });
    await settle();
    vi.advanceTimersByTime(40_000);
    asked[0]?.answer(Response.json({ message: "Too many points, allowed: 4" }, { status: 400 }));
    await settle();
    expect(asked).toHaveLength(2);
    expect(asked[1]?.signal.aborted).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect((await search).result).toEqual({ ok: false, error: "unavailable" });
    expect(asked[1]?.signal.aborted).toBe(true);
  });

  it("says when a refusal of too many points names no limit, and tries no more than once again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const unread = answeringFetch(() =>
      Response.json({ message: "Too many points" }, { status: 400 }),
    );
    const provider = graphHopper(KEY, fresh());
    expect((await provider.findRoutes({ points: along(6), alternatives: 3 })).result).toEqual({
      ok: false,
      error: "badInput",
    });
    expect(unread).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "routing_plan_limit_lower",
      expect.objectContaining({ allowed: null, configured: 5 }),
    );
    const twice = answeringFetch(() =>
      Response.json({ message: "Too many points, allowed: 3" }, { status: 400 }),
    );
    expect((await provider.findRoutes({ points: along(6), alternatives: 3 })).result).toEqual({
      ok: false,
      error: "badInput",
    });
    expect(twice).toHaveBeenCalledTimes(2);
    warn.mockClear();
    answeringFetch(() => Response.json({ message: "allowed: 1" }, { status: 400 }));
    await provider.findRoutes({ points: along(2), alternatives: 3 });
    expect(warn.mock.calls.map(([event]) => event)).not.toContain("routing_plan_limit_lower");
  });

  it("names no plan limit for a first leg's 400 about something else", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = answeringFetch(() =>
      Response.json({ message: "Cannot find point 1: 45.1,15.1" }, { status: 400 }),
    );
    expect(
      (await graphHopper(KEY, fresh()).findRoutes({ points: along(6), alternatives: 3 })).result,
    ).toEqual({ ok: false, error: "badInput" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.map(([event]) => event)).toEqual(["routing_request_failed"]);
  });

  it("charges 2 between two points, else each leg's credits by the plan's points", () => {
    const paid = graphHopper({ ...KEY, GRAPHHOPPER_MAX_POINTS: "30" }, fresh());
    expect([2, 30, 50].map((count) => paid.credits(count))).toEqual([2, 3, 6]);
    const free = graphHopper({}, fresh());
    expect([2, 3, 6, 12].map((count) => free.credits(count))).toEqual([2, 1, 2, 3]);
  });
});
