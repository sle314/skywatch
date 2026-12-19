import { describe, expect, it } from "vitest";
import { msUntilTomorrow } from "@/shared/today";

describe("msUntilTomorrow", () => {
  it("counts to the next local midnight, across a month's end", () => {
    expect(msUntilTomorrow(new Date(2026, 11, 19, 23, 59, 30))).toBe(30_000);
    expect(msUntilTomorrow(new Date(2026, 11, 31, 0, 0, 0))).toBe(24 * 3_600_000);
  });
});
