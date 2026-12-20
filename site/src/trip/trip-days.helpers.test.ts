import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import type { Stop } from "@/trip/stops";
import { driveDays, type StopTimes, stopTimes } from "@/trip/timeline";
import { tripDays } from "@/trip/trip-days.helpers";
import { stopRows } from "@/trip/trip-workspace.helpers";

const t = createTranslator({ locale: "en", messages });

const stop = (kind: Stop["kind"], name: string, km: number, hours: number): Stop => ({
  id: name,
  kind,
  name,
  countryCode: "SI",
  latitude: 0,
  longitude: 0,
  km,
  seconds: hours * 3600,
});

const HOUR = 3_600_000;

/** The trip's days with a forecast hour at every arrival, so each row has weather. */
function daysOf(
  stops: Stop[],
  drive: number[],
  times: (timeline: ReturnType<typeof driveDays>) => StopTimes | null,
) {
  const timeline = driveDays(stops, drive);
  const at = times(timeline);
  const arrivals = at?.arrivals ?? stops.map(() => 0);
  const hours = arrivals.map((arrival) => [
    {
      time: Math.floor(arrival / HOUR) * HOUR,
      temperature: 3,
      code: 0,
      precipitation: 0,
      precipitationProbability: 0,
      windSpeed: 10,
    },
  ]);
  const forecast = { days: { from: 0, to: Date.parse("2027-01-01T00:00Z") }, hours };
  return tripDays(stops, timeline, at, stopRows(stops, at, forecast, t, "UTC"), t, "UTC");
}

describe("tripDays", () => {
  // Driving 2 h a day from Sat 22:00 UTC: the first night is at Ljubljana (1 h on), as Celje
  // (2.5 h) is past 2 h + 10%; the second day leaves Sun 22:00 and crosses midnight before
  // Maribor.
  const driven = [
    stop("start", "Zagreb", 0, 0),
    stop("town", "Ljubljana", 140, 1),
    stop("town", "Celje", 200, 2.5),
    stop("end", "Maribor", 260, 3),
  ];
  const departure = Date.parse("2026-12-19T22:00:00Z");
  const leaving = (timeline: ReturnType<typeof driveDays>) => stopTimes(timeline, departure);
  // Days start at the departure's time on the viewer's clock.
  beforeEach(() => vi.stubEnv("TZ", "UTC"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps a trip without nights one list without a header, dated where the date changes", () => {
    const [day, ...more] = daysOf(driven, [], leaving);
    expect(more).toEqual([]);
    expect(day).toMatchObject({ key: "day-1", label: "Along the way", header: null, night: null });
    expect(day?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Zagreb", "22:00", "Sat, Dec 19"],
      ["Ljubljana", "23:00", null],
      ["Celje", "00:30", "Sun, Dec 20"],
      ["Maribor", "01:00", null],
    ]);
  });

  it("gives each day its route, distance, driving time, times and night", () => {
    const days = daysOf(driven, [2], leaving);
    expect(days.map((day) => [day.key, day.label, day.header, day.night])).toEqual([
      [
        "day-1",
        "Day 1 stops",
        {
          title: "Day 1 · Sat, Dec 19",
          route: "Zagreb → Ljubljana",
          drive: "140 km · 1 h 0 min driving",
          times: "Leaves 22:00, arrives 23:00",
        },
        "Night in Ljubljana · leaves Sun 22:00",
      ],
      [
        "day-2",
        "Day 2 stops",
        {
          title: "Day 2 · Sun, Dec 20",
          route: "Ljubljana → Maribor",
          drive: "120 km · 2 h 0 min driving",
          times: "Leaves 22:00, arrives 00:00",
        },
        null,
      ],
    ]);
  });

  it("opens a day at the night's stop, leaving then, without its weather or a date", () => {
    const [first, second] = daysOf(driven, [2], leaving);
    expect(first?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Zagreb", "22:00", null],
      ["Ljubljana", "23:00", null],
    ]);
    expect(first?.rows[1]?.weather).not.toBeNull();
    // Driven past midnight, the first row after it is dated, once.
    expect(second?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Ljubljana", "22:00", null],
      ["Celje", "23:30", null],
      ["Maribor", "00:00", "Mon, Dec 21"],
    ]);
    expect(second?.rows[0]).toMatchObject({ weather: null, note: null });
  });

  it("heads each day by its number without a departure, and names the night", () => {
    const days = daysOf(driven, [2], () => null);
    expect(days.map((day) => [day.header?.title, day.header?.times, day.night])).toEqual([
      ["Day 1", null, "Night in Ljubljana"],
      ["Day 2", null, null],
    ]);
    expect(days[1]?.header?.drive).toBe("120 km · 2 h 0 min driving");
    expect(days.flatMap((day) => day.rows.map((row) => [row.time, row.heading]))).toEqual(
      days.flatMap((day) => day.rows.map(() => [null, null])),
    );
  });

  it("names no night where the car leaves as soon as it gets in, after a long stretch", () => {
    // 30 h to Ljubljana on a 2 h day: in Mon 04:00, past Sunday's 22:00, so it drives straight on.
    const ferry = [
      stop("start", "Zagreb", 0, 0),
      stop("town", "Ljubljana", 140, 30),
      stop("end", "Maribor", 260, 31),
    ];
    const days = daysOf(ferry, [2], leaving);
    expect(days).toHaveLength(2);
    expect(days.map((day) => day.night)).toEqual([null, null]);
    expect(days[1]?.header?.times).toBe("Leaves 04:00, arrives 05:00");
  });
});
