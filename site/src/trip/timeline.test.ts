import { afterEach, describe, expect, it, vi } from "vitest";
import { dayTimeline, stopTimes } from "@/trip/timeline";

const HOUR = 3600;

const at = (hours: number) => ({ seconds: hours * HOUR });

afterEach(() => vi.unstubAllEnvs());

describe("dayTimeline", () => {
  it("ends a day at each overnight, numbering the days after it", () => {
    const timeline = dayTimeline([at(0), at(3), at(5), at(9), at(10)], [1, 3]);
    expect(timeline).toEqual([
      { seconds: 0, day: 0, overnight: false },
      { seconds: 3 * HOUR, day: 0, overnight: true },
      { seconds: 5 * HOUR, day: 1, overnight: false },
      { seconds: 9 * HOUR, day: 1, overnight: true },
      { seconds: 10 * HOUR, day: 2, overnight: false },
    ]);
  });

  it("gives a trip without overnights one day, and never ends a day at the last stop", () => {
    expect(dayTimeline([at(0), at(20), at(40)], []).every((stop) => stop.day === 0)).toBe(true);
    expect(dayTimeline([at(0), at(20), at(40)], [2]).at(-1)).toEqual({
      seconds: 40 * HOUR,
      day: 0,
      overnight: false,
    });
  });
});

describe("stopTimes", () => {
  it("leaves each morning at the departure's time of day", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    const timeline = dayTimeline([at(0), at(4), at(8)], [1]);
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 19, 12), Date.UTC(2026, 11, 20, 12)],
      leaves: [null, Date.UTC(2026, 11, 20, 8), null],
    });
  });

  it("starts a day overrun by a long stretch (a ferry) when the car gets in", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 30 h to the next stop: in Sun 14:00, past Sunday's 08:00.
    const timeline = dayTimeline([at(0), at(30), at(32)], [1]);
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 20, 14), Date.UTC(2026, 11, 20, 16)],
      leaves: [null, Date.UTC(2026, 11, 20, 14), null],
    });
  });

  it("still spends the night after a day an overrun started past its morning", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 54 h to the next stop: in Mon 14:00, past Sunday's and Monday's 08:00; a night 4 h on.
    const timeline = dayTimeline([at(0), at(54), at(58), at(60)], [1, 2]);
    expect(stopTimes(timeline, departure).leaves).toEqual([
      null,
      Date.UTC(2026, 11, 21, 14),
      Date.UTC(2026, 11, 22, 8),
      null,
    ]);
  });

  it("keeps the morning's time of day when the clocks go forward overnight", () => {
    // Zagreb skips from 02:00 to 03:00 on Sun 28 Mar 2027. Leaving Sat 27 Mar 08:00 CET (07:00Z),
    // Sunday's drive starts at 08:00 CEST (06:00Z), not 24 h on (07:00Z, 09:00 CEST).
    vi.stubEnv("TZ", "Europe/Zagreb");
    const departure = Date.UTC(2027, 2, 27, 7);
    const timeline = dayTimeline([at(0), at(4), at(6)], [1]);
    const times = stopTimes(timeline, departure);
    expect(times.leaves[1]).toBe(Date.UTC(2027, 2, 28, 6));
    expect(times.arrivals[2]).toBe(Date.UTC(2027, 2, 28, 8));
  });

  it("adds the driving time alone when driving without stops", () => {
    const departure = Date.UTC(2026, 11, 19, 8);
    const timeline = dayTimeline([at(0), at(20), at(40)], []);
    expect(stopTimes(timeline, departure).arrivals).toEqual([
      departure,
      departure + 20 * HOUR * 1000,
      departure + 40 * HOUR * 1000,
    ]);
  });
});
