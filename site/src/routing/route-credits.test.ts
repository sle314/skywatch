import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routes/route";

const plan = vi.hoisted(() => ({
  extra: 0,
  spent: 0,
  allowed: [] as boolean[],
  signals: [] as (AbortSignal | undefined)[],
}));

vi.mock("@/routing/provider", () => ({
  routingProvider: () => ({
    findRoutes: async ({
      signal,
      canSpend,
    }: {
      signal?: AbortSignal;
      canSpend?: (extra: number) => Promise<boolean>;
    }) => {
      plan.signals.push(signal);
      // As GraphHopper learning a lower limit mid-search, asking before it retries with smaller legs.
      if (plan.extra > 0) {
        const allowed = (await canSpend?.(plan.extra)) ?? true;
        plan.allowed.push(allowed);
        if (!allowed) return { result: { ok: false, error: "tooMany" }, spent: plan.spent };
      }
      return { result: { ok: false, error: "unavailable" }, spent: plan.spent };
    },
    credits: (points: number) => points - 1,
  }),
}));

const zagreb = { latitude: 45.8131, longitude: 15.9819 };
const search = (points: number, ip: string) =>
  new Request("http://localhost/api/routes", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ points: Array.from({ length: points }, () => zagreb) }),
  });

describe("POST /api/routes credits", () => {
  it("charges what a search spent beyond its price and the extra it was allowed, and hands the provider the request's signal", async () => {
    Object.assign(plan, { extra: 3, spent: 9, allowed: [] });
    const request = search(2, "192.0.2.7");
    expect((await POST(request)).status).toBe(502);
    expect(plan.signals.at(-1)).toBe(request.signal);
    expect(plan.allowed).toEqual([true]);
    // Charged 1 up front, 3 when allowed and 5 more once spent: 31 of the hour's 40 are left.
    Object.assign(plan, { extra: 0, spent: 0 });
    expect((await POST(search(33, "192.0.2.7"))).status).toBe(429);
    expect((await POST(search(32, "192.0.2.7"))).status).toBe(502);
  });

  it("refuses a retry the hour can't pay for, charging only what was spent", async () => {
    Object.assign(plan, { extra: 40, spent: 1, allowed: [] });
    const refused = await POST(search(2, "192.0.2.8"));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ ok: false, error: "tooMany" });
    expect(plan.allowed).toEqual([false]);
    // Only the 1 credit charged up front counts: 39 are left.
    Object.assign(plan, { extra: 0, spent: 0 });
    expect((await POST(search(41, "192.0.2.8"))).status).toBe(429);
    expect((await POST(search(40, "192.0.2.8"))).status).toBe(502);
  });
});
