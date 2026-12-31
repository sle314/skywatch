import { afterEach, describe, expect, it, vi } from "vitest";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";

const HOUR = 3600;

const at = (hours: number) => ({ seconds: hours * HOUR });
/** A ferry from `from` to `to` hours of driving. */
const aboard = (from: number, to: number) => [{ fromSeconds: from * HOUR, toSeconds: to * HOUR }];

afterEach(() => vi.unstubAllEnvs());

describe("dayTimeline", () => {
  it("ends a day at each overnight, numbering the days after it", () => {
    const timeline = dayTimeline([at(0), at(3), at(5), at(9), at(10)], [1, 3]);
    expect(timeline).toEqual([
      { seconds: 0, breaks: 0, day: 0, overnight: false, ferry: false },
      { seconds: 3 * HOUR, breaks: 0, day: 0, overnight: true, ferry: false },
      { seconds: 5 * HOUR, breaks: 0, day: 1, overnight: false, ferry: false },
      { seconds: 9 * HOUR, breaks: 0, day: 1, overnight: true, ferry: false },
      { seconds: 10 * HOUR, breaks: 0, day: 2, overnight: false, ferry: false },
    ]);
  });

  it("marks a day that crossed by ferry, not one ending at its quay or starting where it lands", () => {
    const ferries = [{ fromSeconds: 4 * HOUR, toSeconds: 12 * HOUR }];
    const timeline = dayTimeline([at(0), at(4), at(12), at(14), at(16)], [1, 2, 3], ferries);
    expect(timeline.map((stop) => stop.ferry)).toEqual([false, false, true, false, false]);
    // A day that ends on board crossed by it too.
    expect(dayTimeline([at(0), at(6), at(14)], [1], ferries)[1]?.ferry).toBe(true);
  });

  it("gives a trip without overnights one day, and never ends a day at the last stop", () => {
    expect(dayTimeline([at(0), at(20), at(40)], []).every((stop) => stop.day === 0)).toBe(true);
    expect(dayTimeline([at(0), at(20), at(40)], [2]).at(-1)).toEqual({
      seconds: 40 * HOUR,
      breaks: 0,
      day: 0,
      overnight: false,
      ferry: false,
    });
  });
});

describe("stopTimes", () => {
  it("arrives later by the breaks taken on the way, counted afresh each day", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    const breaks = { on: true, everyHours: 2, minutes: 15 };
    // 5 h on day 1 (two breaks), then 3 h on day 2 (one).
    const timeline = dayTimeline([at(0), at(5), at(8)], [1], [], breaks);
    expect(timeline.map((stop) => stop.breaks / 60)).toEqual([0, 30, 15]);
    // Hours on board earn no break: 3 h of driving around a 10 h crossing take one.
    const crossing = dayTimeline([at(0), at(13)], [], aboard(1, 11), breaks);
    expect(crossing[1]?.breaks).toBe(15 * 60);
    expect(stopTimes(timeline, departure).arrivals).toEqual([
      departure,
      Date.UTC(2026, 11, 19, 13, 30),
      Date.UTC(2026, 11, 20, 11, 15),
    ]);
  });

  it("leaves each morning at the departure's time of day", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    const timeline = dayTimeline([at(0), at(4), at(8)], [1]);
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 19, 12), Date.UTC(2026, 11, 20, 12)],
      leaves: [null, Date.UTC(2026, 11, 20, 8), null],
    });
  });

  it("starts the day after a ferry when the car gets in, the night spent on board", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 30 h to the next stop, 28 h of it on board: in Sun 14:00, past Sunday's 08:00.
    const timeline = dayTimeline([at(0), at(30), at(32)], [1], aboard(1, 29));
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 20, 14), Date.UTC(2026, 11, 20, 16)],
      leaves: [null, Date.UTC(2026, 11, 20, 14), null],
    });
  });

  it("rests 6 h after a day with no ferry, however long", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // In Sun 06:00, 08:00 and 14:00.
    const leaves = (hours: number) =>
      stopTimes(dayTimeline([at(0), at(hours), at(hours + 2)], [1]), departure).leaves[1];
    expect(leaves(22)).toBe(Date.UTC(2026, 11, 20, 12));
    expect(leaves(24)).toBe(Date.UTC(2026, 11, 20, 14));
    expect(leaves(30)).toBe(Date.UTC(2026, 11, 20, 20));
  });

  it("leaves on arrival after a short crossing too, at its time of day if that is later", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // An hour on board. 20 h: in Sun 04:00, so Sun 08:00 (on the road, 10:00); 25 h: in Sun
    // 09:00, leaving then.
    const leaves = (hours: number) =>
      stopTimes(dayTimeline([at(0), at(hours), at(hours + 2)], [1], aboard(2, 3)), departure)
        .leaves[1];
    expect(leaves(20)).toBe(Date.UTC(2026, 11, 20, 8));
    expect(leaves(25)).toBe(Date.UTC(2026, 11, 20, 9));
  });

  it("still spends the night after a day an overrun started past its morning", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 54 h to the next stop by ferry: in Mon 14:00, past Sunday's and Monday's 08:00; a night
    // 4 h on.
    const timeline = dayTimeline([at(0), at(54), at(58), at(60)], [1, 2], aboard(1, 53));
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

  describe("with each later day's own leaving time", () => {
    // Sun 20 Dec 2026, 10:00 UTC.
    const sunday = Date.UTC(2026, 11, 20, 10);
    /** When day 2 leaves after a first day of `hours`, leaving at `time`. */
    const dayTwo = (hours: number, time: string, departure = sunday) =>
      stopTimes(dayTimeline([at(0), at(hours), at(hours + 2)], [1]), departure, [time]).leaves[1];

    it("leaves at a day's own time, the others at the departure's", () => {
      vi.stubEnv("TZ", "UTC");
      const days = dayTimeline([at(0), at(4), at(8), at(12), at(16)], [1, 2, 3]);
      expect(stopTimes(days, sunday, [null, "06:00"]).leaves).toEqual([
        null,
        Date.UTC(2026, 11, 21, 10),
        Date.UTC(2026, 11, 22, 6),
        Date.UTC(2026, 11, 23, 10),
        null,
      ]);
    });

    it("rests at least 6 h after arriving, never on arrival nor a whole day later", () => {
      vi.stubEnv("TZ", "UTC");
      // In Sun 23:00: Mon 05:00 is 6 h on.
      expect(dayTwo(13, "05:00")).toBe(Date.UTC(2026, 11, 21, 5));
      // In Mon 02:00: Mon 05:00 and 01:00 are too soon, so 6 h after arriving.
      expect(dayTwo(16, "05:00")).toBe(Date.UTC(2026, 11, 21, 8));
      expect(dayTwo(16, "01:00")).toBe(Date.UTC(2026, 11, 21, 8));
      // In Sun 20:00: a 22:00 day leaves the next evening, not the same one.
      expect(dayTwo(10, "22:00")).toBe(Date.UTC(2026, 11, 21, 22));
    });

    it("plans each day on the date after the one the last was planned for, past its rest", () => {
      vi.stubEnv("TZ", "UTC");
      // Leaving Mon 20:00, 23 h on arrives Tue 19:00: Tue 20:00 is too soon, so Wed 01:00. In
      // Wed 09:00, day 3 leaves Wed 20:00, the evening after day 2's, not Thu's.
      const days = dayTimeline([at(0), at(23), at(31), at(33)], [1, 2]);
      expect(stopTimes(days, Date.UTC(2026, 11, 21, 20)).leaves).toEqual([
        null,
        Date.UTC(2026, 11, 23, 1),
        Date.UTC(2026, 11, 23, 20),
        null,
      ]);
      // Leaving Sat 08:00, a day 2 at 08:00 after 45 h on the road rests to Mon 11:00; day 3
      // leaves Tue 08:00, not Monday's 08:00 already gone.
      const long = dayTimeline([at(0), at(45), at(49), at(51)], [1, 2]);
      expect(stopTimes(long, Date.UTC(2026, 11, 19, 8), ["08:00"]).leaves.slice(1, 3)).toEqual([
        Date.UTC(2026, 11, 21, 11),
        Date.UTC(2026, 11, 22, 8),
      ]);
    });

    it("leaves on arrival after a ferry past the day's own time", () => {
      vi.stubEnv("TZ", "UTC");
      // Leaving Sat 08:00, a 45 h ferry is in Mon 05:00, past Sunday's 06:00.
      const ferry = dayTimeline([at(0), at(45), at(47)], [1], aboard(1, 45));
      expect(stopTimes(ferry, Date.UTC(2026, 11, 19, 8), ["06:00"]).leaves[1]).toBe(
        Date.UTC(2026, 11, 21, 5),
      );
    });

    it("leaves on the next date after a long day, at a time later in the day than the last start", () => {
      vi.stubEnv("TZ", "UTC");
      // Leaving Sat 08:00, 17 h on arrives Sun 01:00: Sat 20:00 would be before it.
      expect(dayTwo(17, "20:00", Date.UTC(2026, 11, 19, 8))).toBe(Date.UTC(2026, 11, 20, 20));
    });

    it("rests 6 h after a day past a day's most driving when the next has its own time", () => {
      vi.stubEnv("TZ", "UTC");
      // Leaving Sat 08:00, 17 h on arrives Sun 01:00: a night chosen that far, not a ferry.
      expect(dayTwo(17, "05:00", Date.UTC(2026, 11, 19, 8))).toBe(Date.UTC(2026, 11, 20, 7));
    });

    it("keeps a day's own time when the clocks go forward overnight", () => {
      vi.stubEnv("TZ", "Europe/Zagreb");
      // Leaving Sat 27 Mar 2027 08:00 CET (07:00Z): Sunday 06:00 CEST is 04:00Z.
      expect(dayTwo(4, "06:00", Date.UTC(2027, 2, 27, 7))).toBe(Date.UTC(2027, 2, 28, 4));
      // A 16 h day over that night still leaves next morning at the departure's time, 7 h on.
      const long = stopTimes(dayTimeline([at(0), at(16), at(18)], [1]), Date.UTC(2027, 2, 27, 7));
      expect(long.leaves[1]).toBe(Date.UTC(2027, 2, 28, 6));
    });

    it("leaves day 15 and later at the departure's time", () => {
      vi.stubEnv("TZ", "UTC");
      const hourly = Array.from({ length: 17 }, (_, index) => at(index));
      const nightly = hourly.slice(1, -1).map((_, index) => index + 1);
      const leaves = stopTimes(
        dayTimeline(hourly, nightly),
        sunday,
        Array.from({ length: 13 }, () => "06:00"),
      ).leaves;
      expect(new Date(leaves[13] ?? 0).getUTCHours()).toBe(6);
      expect(new Date(leaves[14] ?? 0).getUTCHours()).toBe(10);
    });
  });

  it("starts the day after a ferry in before its time of day the next date, not again that day", () => {
    vi.stubEnv("TZ", "UTC");
    // Leaving Sat 08:00, the ferry is in Mon 05:00 (45 h); 4 h on, the next day leaves Tue 08:00.
    const ferry = dayTimeline([at(0), at(45), at(49), at(51)], [1, 2], aboard(1, 45));
    expect(stopTimes(ferry, Date.UTC(2026, 11, 19, 8)).leaves).toEqual([
      null,
      Date.UTC(2026, 11, 21, 5),
      Date.UTC(2026, 11, 22, 8),
      null,
    ]);
  });

  it("rests 6 h after a long day from a ferry's arrival, though its time of day comes sooner", () => {
    vi.stubEnv("TZ", "UTC");
    // The ferry in Sun 14:00 (30 h); 13 h on arrives Mon 03:00, 5 h before 08:00.
    const ferry = dayTimeline([at(0), at(30), at(43), at(45)], [1, 2], aboard(1, 30));
    expect(stopTimes(ferry, Date.UTC(2026, 11, 19, 8)).leaves[2]).toBe(Date.UTC(2026, 11, 21, 9));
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
