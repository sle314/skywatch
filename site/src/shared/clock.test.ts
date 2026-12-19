import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { msUntilNextTick, nextHourStart, tickStart } from "@/shared/clock";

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

describe("on the night the clocks go back", () => {
  // Zagreb goes from 03:00 summer time back to 02:00 at 01:00 UTC on 25 October 2026, so the
  // local hour from 02:00 comes twice.
  beforeEach(() => {
    vi.stubEnv("TZ", "Europe/Zagreb");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  const firstPass = new Date(Date.UTC(2026, 9, 25, 0, 30));
  const secondPass = new Date(Date.UTC(2026, 9, 25, 1, 30));

  it("moves on an hour at a time through the repeated hour", () => {
    expect([firstPass.getHours(), secondPass.getHours()]).toEqual([2, 2]);
    expect(msUntilNextTick(firstPass, "hour")).toBe(30 * 60_000);
    expect(nextHourStart(firstPass)).toBe(Date.UTC(2026, 9, 25, 1));
    expect(tickStart(secondPass, "hour")).toBe(Date.UTC(2026, 9, 25, 1));
    expect(tickStart(secondPass, "hour")).not.toBe(tickStart(firstPass, "hour"));
  });
});
