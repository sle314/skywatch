import { afterEach, describe, expect, it, vi } from "vitest";
import type { Stop } from "@/trip/stops";
import { driveDays, stopTimes } from "@/trip/timeline";

const HOUR = 3600;

const at = (hours: number, kind: Stop["kind"] = "town") => ({ kind, seconds: hours * HOUR });

const nights = (timeline: ReturnType<typeof driveDays>) =>
  timeline.flatMap((stop) => (stop.overnight ? [stop.seconds / HOUR] : []));

afterEach(() => vi.unstubAllEnvs());

describe("driveDays", () => {
  describe("with chosen nights", () => {
    // A town every half hour on a 25 h drive.
    const stops = Array.from({ length: 51 }, (_, index) =>
      at(index / 2, index === 0 ? "start" : index === 50 ? "end" : "town"),
    );
    const town = (hours: number) => hours * 2;
    const byHours = nights(driveDays(stops, [8]));

    it("ends a day at the next chosen night within a day's most driving, past its hours", () => {
      expect(byHours).toEqual([8.5, 17]);
      // A town just past day 1's night: day 1 runs on to it.
      expect(nights(driveDays(stops, [8], [town(9)]))).toEqual([9, 17.5]);
      // 16 h from the start, the most a day drives: day 1 still ends there.
      expect(nights(driveDays(stops, [8], [town(16)]))).toEqual([16, 24.5]);
      // Day 3's town, beyond 16 h: day 1 as the hours make it, day 2 on to the town.
      expect(nights(driveDays(stops, [8], [town(20)]))).toEqual([8.5, 20]);
    });

    it("never runs a day's hours past a chosen night out of a day's reach", () => {
      // 16 h a day, no town within them: the hours' night is the town at 23 h, past the chosen
      // one at 20 h.
      const sparse = [at(0, "start"), at(17, "mark"), at(20, "mark"), at(23), at(30, "end")];
      expect(nights(driveDays(sparse, [16]))).toEqual([23]);
      expect(nights(driveDays(sparse, [16], [2]))).toEqual([20]);
    });

    it("ends day 1 early at a town before its night, the hours going on from there", () => {
      expect(nights(driveDays(stops, [8], [town(3)]))).toEqual([3, 11.5, 20]);
    });

    it("counts each day's own hours across the chosen nights", () => {
      // Day 2 drives 2 h after a chosen first night; day 3 on repeats the last, 6 h.
      expect(nights(driveDays(stops, [8, 2, 6], [town(4)]))).toEqual([4, 6, 12.5, 19]);
    });

    it("drives without stops between the chosen nights when no hours are set", () => {
      expect(nights(driveDays(stops, [], [town(5), town(15)]))).toEqual([5, 15]);
      const timeline = driveDays(stops, [], [town(5), town(5)]);
      expect(nights(timeline)).toEqual([5]);
      expect(timeline.at(-1)?.day).toBe(1);
    });

    it("spends a night at a chosen night's own stop as at a town", () => {
      const own = [at(0, "start"), at(2, "mark"), at(3, "night"), at(4.2, "mark"), at(7, "end")];
      expect(nights(driveDays(own, [4]))).toEqual([3]);
    });
  });

  it("ends each day at the last town within its hours and a tenth, repeating the last", () => {
    // A town every half hour on a 25 h drive, at 4 h, 8 h, then 3 h a day.
    const stops = Array.from({ length: 51 }, (_, index) =>
      at(index / 2, index === 0 ? "start" : index === 50 ? "end" : "town"),
    );
    const timeline = driveDays(stops, [4, 8, 3]);
    // The second day drives 8.5 h, within 8 h + 10%.
    expect(nights(timeline)).toEqual([4, 12.5, 15.5, 18.5, 21.5, 24.5]);
    expect(timeline.at(-1)).toEqual({ seconds: 25 * HOUR, day: 6, overnight: false });
  });

  it("drives on to the next stop when none is within the day's hours", () => {
    const timeline = driveDays([at(0, "start"), at(10), at(12, "end")], [4]);
    expect(timeline.map((stop) => [stop.day, stop.overnight])).toEqual([
      [0, false],
      [0, true],
      [1, false],
    ]);
  });

  it("spends the night at a town before a later km mark", () => {
    const withTown = driveDays(
      [at(0, "start"), at(2, "mark"), at(3), at(4.2, "mark"), at(7, "end")],
      [4],
    );
    expect(nights(withTown)).toEqual([3]);
    // An 8 h day takes a town from halfway through it, a 1.5 h day one within its last hour.
    const long = (town: number) => [at(0, "start"), at(town), at(8, "mark"), at(13, "end")];
    expect(nights(driveDays(long(4.1), [8]))).toEqual([4.1]);
    expect(nights(driveDays(long(3.9), [8]))).toEqual([8]);
    const short = [at(0, "start"), at(0.6), at(1.5, "mark"), at(2, "end")];
    expect(nights(driveDays(short, [1.5]))).toEqual([0.6]);
  });

  it("drives on to the first town past the hours when none is within them", () => {
    const marksOnly = driveDays(
      [at(0, "start"), at(2, "mark"), at(4.2, "mark"), at(6), at(8, "end")],
      [4],
    );
    expect(nights(marksOnly)).toEqual([6]);
  });

  it("spends the night at a km mark only when no town is near the day's hours", () => {
    const stops = [
      at(0, "start"),
      at(1),
      at(2, "mark"),
      at(3, "mark"),
      at(3.9, "mark"),
      at(6.1),
      at(9, "end"),
    ];
    expect(nights(driveDays(stops, [4]))).toEqual([3.9, 6.1]);
  });

  it("gives a trip driven without stops one day", () => {
    const timeline = driveDays([at(0, "start"), at(20), at(40, "end")], []);
    expect(timeline.every((stop) => stop.day === 0 && !stop.overnight)).toBe(true);
  });

  it("numbers the days by driving time alone, for a trip without a departure", () => {
    const timeline = driveDays([at(0, "start"), at(3), at(5), at(9), at(10, "end")], [5]);
    expect(timeline.map((stop) => stop.day)).toEqual([0, 0, 0, 1, 1]);
  });
});

describe("stopTimes", () => {
  it("leaves each morning at the departure's time of day", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    const timeline = driveDays([at(0, "start"), at(4), at(8, "end")], [4]);
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 19, 12), Date.UTC(2026, 11, 20, 12)],
      leaves: [null, Date.UTC(2026, 11, 20, 8), null],
    });
  });

  it("starts a day overrun by a long stretch (a ferry) when the car gets in", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 30 h to the next stop: in Sun 14:00, past Sunday's 08:00.
    const timeline = driveDays([at(0, "start"), at(30), at(32, "end")], [4]);
    expect(stopTimes(timeline, departure)).toEqual({
      arrivals: [departure, Date.UTC(2026, 11, 20, 14), Date.UTC(2026, 11, 20, 16)],
      leaves: [null, Date.UTC(2026, 11, 20, 14), null],
    });
  });

  it("still spends the night after a day an overrun started past its morning", () => {
    vi.stubEnv("TZ", "UTC");
    const departure = Date.UTC(2026, 11, 19, 8);
    // 54 h to the next stop: in Mon 14:00, past Sunday's and Monday's 08:00; a night 4 h on.
    const timeline = driveDays([at(0, "start"), at(54), at(58), at(60, "end")], [4]);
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
    const timeline = driveDays([at(0, "start"), at(4), at(6, "end")], [4]);
    const times = stopTimes(timeline, departure);
    expect(times.leaves[1]).toBe(Date.UTC(2027, 2, 28, 6));
    expect(times.arrivals[2]).toBe(Date.UTC(2027, 2, 28, 8));
  });

  it("adds the driving time alone when driving without stops", () => {
    const departure = Date.UTC(2026, 11, 19, 8);
    const timeline = driveDays([at(0, "start"), at(20), at(40, "end")], []);
    expect(stopTimes(timeline, departure).arrivals).toEqual([
      departure,
      departure + 20 * HOUR * 1000,
      departure + 40 * HOUR * 1000,
    ]);
  });
});
