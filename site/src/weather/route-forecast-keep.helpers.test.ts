import { describe, expect, it } from "vitest";
import { HOUR_MS } from "@/shared/clock";
import {
  decodeSlot,
  encodeSlot,
  isKeptSlots,
  PLACE_DAYS_STORED,
  pruned,
  ROUTE_FRESH_MS,
} from "@/weather/route-forecast-keep.helpers";

const DAY = Date.parse("2026-12-19T00:00Z");

describe("kept route forecast", () => {
  it("keeps a place-day's hours as they were, and prunes the stale and the oldest past the cap", () => {
    const placeHours = {
      timeZone: "Europe/Zagreb",
      hours: [0, 1].map((hour) => ({
        time: DAY + hour * HOUR_MS,
        temperature: 4 + hour,
        code: 61,
        precipitation: hour ? null : 0.4,
        precipitationProbability: hour ? null : 80,
        windSpeed: 12,
        windGusts: hour ? 30 : null,
        humidity: 70 + hour,
      })),
    };
    const kept = encodeSlot(5, DAY, placeHours);
    const read = JSON.parse(JSON.stringify({ v: 2, slots: { a: kept } }));
    expect(isKeptSlots(read)).toBe(true);
    expect(isKeptSlots({ ...read, v: 1 })).toBe(false);
    expect(decodeSlot(read.slots.a)).toEqual(placeHours);

    const now = ROUTE_FRESH_MS + 10;
    const slots = Object.fromEntries(
      Array.from({ length: PLACE_DAYS_STORED + 2 }, (_, index) => [
        `p${index}`,
        { ...kept, at: index + 10 },
      ]),
    );
    const left = pruned(slots, now);
    expect(Object.keys(left)).toHaveLength(PLACE_DAYS_STORED);
    // p0 asked 30 minutes ago, p1 the oldest of those still fresh.
    expect(left.p0).toBeUndefined();
    expect(left.p1).toBeUndefined();
    expect(left.p2).toBeDefined();
  });
});
