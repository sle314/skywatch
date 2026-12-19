import { describe, expect, it } from "vitest";
import { msUntilNextTick, tickStart } from "@/shared/clock";

describe("msUntilNextTick", () => {
  it("counts to the next local midnight, across a month's end", () => {
    expect(msUntilNextTick(new Date(2026, 11, 19, 23, 59, 30), "day")).toBe(30_000);
    expect(msUntilNextTick(new Date(2026, 11, 31, 0, 0, 0), "day")).toBe(24 * 3_600_000);
  });

  it("counts to the next full hour, across a day's end", () => {
    expect(msUntilNextTick(new Date(2026, 11, 19, 10, 59, 30), "hour")).toBe(30_000);
    expect(msUntilNextTick(new Date(2026, 11, 31, 23, 0, 0), "hour")).toBe(3_600_000);
  });
});

describe("tickStart", () => {
  it("tells moments in the same hour or day apart from the next", () => {
    const morning = new Date(2026, 11, 19, 10, 5);
    expect(tickStart(new Date(2026, 11, 19, 10, 55), "hour")).toBe(tickStart(morning, "hour"));
    expect(tickStart(new Date(2026, 11, 19, 11, 0), "hour")).not.toBe(tickStart(morning, "hour"));
    expect(tickStart(new Date(2026, 11, 19, 23, 59), "day")).toBe(tickStart(morning, "day"));
    expect(tickStart(new Date(2026, 11, 20, 0, 0), "day")).not.toBe(tickStart(morning, "day"));
  });
});
