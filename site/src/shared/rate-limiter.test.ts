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
