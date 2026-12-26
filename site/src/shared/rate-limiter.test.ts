import { describe, expect, it } from "vitest";
import { rateLimiter } from "@/shared/rate-limiter";

describe("rateLimiter", () => {
  const HOUR = 3_600_000;

  it("allows each client the limit per window, and again once it has passed", async () => {
    const limiter = rateLimiter({ limit: 2, windowMs: HOUR });
    expect(
      await Promise.all([0, 1, 2].map((minute) => limiter.allow("a", minute * 60_000))),
    ).toEqual([true, true, false]);
    expect(await limiter.allow("b", 3 * 60_000)).toBe(true);
    expect(await limiter.allow("a", HOUR - 1)).toBe(false);
    expect(await limiter.allow("a", HOUR)).toBe(true);
  });

  it("adds up weights to the limit, refusing without counting one that would pass it", async () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(await limiter.allow("a", 0, 13)).toBe(true);
    expect(await limiter.allow("a", 1, 13)).toBe(true);
    expect(await limiter.allow("a", 2, 13)).toBe(true);
    // 39 counted: 13 more would pass 40, and isn't counted, so 1 still fits.
    expect(await limiter.allow("a", 3, 13)).toBe(false);
    expect(await limiter.allow("a", 4, 1)).toBe(true);
    expect(await limiter.allow("a", 5, 1)).toBe(false);
  });

  it("refuses a weight above the whole limit, even in a fresh window", async () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(await limiter.allow("a", 0, 41)).toBe(false);
    expect(await limiter.allow("a", 1, 40)).toBe(true);
  });

  it("records weight spent without refusing it, so the next request pays", async () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(await limiter.allow("a", 0, 30)).toBe(true);
    await limiter.record("a", 1, 15);
    expect(await limiter.allow("a", 2, 1)).toBe(false);
    expect(await limiter.allow("a", HOUR, 40)).toBe(true);
    await limiter.record("b", 3, 2);
    expect(await limiter.allow("b", 4, 39)).toBe(false);
    expect(await limiter.allow("b", 5, 38)).toBe(true);
  });

  it("forgets expired clients first, then the oldest, so memory stays bounded", async () => {
    const limiter = rateLimiter({ limit: 1, windowMs: HOUR, maxClients: 2 });
    await limiter.allow("a", 0);
    await limiter.allow("b", HOUR / 2);
    await limiter.allow("c", HOUR);
    expect(limiter.size).toBe(2);
    // "a" expired and was dropped; "b" is still counted.
    expect(await limiter.allow("b", HOUR + 1)).toBe(false);
    await limiter.allow("d", HOUR + 2);
    expect(limiter.size).toBe(2);
    // Full of live clients, the oldest, "b", made room.
    expect(await limiter.allow("b", HOUR + 3)).toBe(true);
  });
});
