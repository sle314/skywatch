import { describe, expect, it } from "vitest";
import { rateLimiter } from "@/shared/rate-limiter";

describe("rateLimiter", () => {
  const HOUR = 3_600_000;

  it("allows each client the limit per window, and again once it has passed", () => {
    const limiter = rateLimiter({ limit: 2, windowMs: HOUR });
    expect([0, 1, 2].map((minute) => limiter.allow("a", minute * 60_000))).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.allow("b", 3 * 60_000)).toBe(true);
    expect(limiter.allow("a", HOUR - 1)).toBe(false);
    expect(limiter.allow("a", HOUR)).toBe(true);
  });

  it("adds up weights to the limit, refusing without counting one that would pass it", () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(limiter.allow("a", 0, 13)).toBe(true);
    expect(limiter.allow("a", 1, 13)).toBe(true);
    expect(limiter.allow("a", 2, 13)).toBe(true);
    // 39 counted: 13 more would pass 40, and isn't counted, so 1 still fits.
    expect(limiter.allow("a", 3, 13)).toBe(false);
    expect(limiter.allow("a", 4, 1)).toBe(true);
    expect(limiter.allow("a", 5, 1)).toBe(false);
  });

  it("refuses a weight above the whole limit, even in a fresh window", () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(limiter.allow("a", 0, 41)).toBe(false);
    expect(limiter.allow("a", 1, 40)).toBe(true);
  });

  it("records weight spent without refusing it, so the next request pays", () => {
    const limiter = rateLimiter({ limit: 40, windowMs: HOUR });
    expect(limiter.allow("a", 0, 30)).toBe(true);
    limiter.record("a", 1, 15);
    expect(limiter.allow("a", 2, 1)).toBe(false);
    expect(limiter.allow("a", HOUR, 40)).toBe(true);
    limiter.record("b", 3, 2);
    expect(limiter.allow("b", 4, 39)).toBe(false);
    expect(limiter.allow("b", 5, 38)).toBe(true);
  });

  it("forgets expired clients first, then the oldest, so memory stays bounded", () => {
    const limiter = rateLimiter({ limit: 1, windowMs: HOUR, maxClients: 2 });
    limiter.allow("a", 0);
    limiter.allow("b", HOUR / 2);
    limiter.allow("c", HOUR);
    expect(limiter.size).toBe(2);
    // "a" expired and was dropped; "b" is still counted.
    expect(limiter.allow("b", HOUR + 1)).toBe(false);
    limiter.allow("d", HOUR + 2);
    expect(limiter.size).toBe(2);
    // Full of live clients, the oldest, "b", made room.
    expect(limiter.allow("b", HOUR + 3)).toBe(true);
  });
});
