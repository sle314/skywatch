import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import {
  bestTrips,
  type TripFigures,
  tripSummary,
  winnersLine,
} from "@/trip/comparison/column-summary.helpers";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import type { Stop } from "@/trip/stops/stops";
import { hourWeather } from "@/weather/hour-weather.fixture";

const t = createTranslator({ locale: "en", messages });
const HOUR = 3600;
const HOUR_MS = HOUR * 1000;
const DEPARTURE = Date.UTC(2026, 11, 19, 9);

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => vi.unstubAllEnvs());

const stop = (name: string, hours: number, kind: Stop["kind"] = "town"): Stop => ({
  id: name,
  kind,
  name,
  countryCode: "FR",
  latitude: 45,
  longitude: 5,
  km: hours * 100,
  seconds: hours * HOUR,
  altitude: null,
});

// Two days: Zagreb to Lyon on the first, Lyon to Lisbon on the second.
const stops = [stop("Zagreb", 0, "start"), stop("Lyon", 8), stop("Lisbon", 16, "end")];
const timeline = dayTimeline(stops, [1]);
const times = stopTimes(timeline, DEPARTURE);
// Dry everywhere but Lisbon, where it rains at 4 mm an hour.
const hours = stops.map((each) =>
  Array.from({ length: 96 }, (_, index) =>
    hourWeather(Date.UTC(2026, 11, 19) + index * HOUR_MS, {
      precipitation: each.name === "Lisbon" ? 4 : 0,
      precipitationProbability: 100,
      code: each.name === "Lisbon" ? 63 : 0,
      temperature: each.name === "Lisbon" ? 14 : 6,
    }),
  ),
);
const input = {
  stops,
  timeline,
  times,
  hours,
  departure: DEPARTURE,
  leaveAt: [],
  distanceKm: 1600,
};

describe("tripSummary", () => {
  it("sums up a timed trip: when, how long, where it sleeps and what weather it drives in", () => {
    const { lines, figures } = tripSummary(input, t);
    expect(lines).toMatchObject({
      leaves: "Sat, Dec 19, 09:00",
      driving: "16 h 0 min",
      days: "2 days, nights at Lyon",
      distance: "1,600 km",
      wet: "4 h 0 min of 16 h 0 min",
      rain: expect.stringMatching(/^4 mm, most at Lisbon at /),
      temperatures: "6° to 14°",
      forecast: null,
    });
    expect(lines.weather).not.toBeNull();
    expect(figures).toMatchObject({
      days: 2,
      drivingSeconds: 16 * HOUR,
      wetSeconds: 4 * HOUR,
      worst: { kind: "rain", seconds: 4 * HOUR, place: "Lisbon" },
      worstWet: { kind: "rain", seconds: 4 * HOUR, place: "Lisbon" },
    });
    expect(figures.doorSeconds).toBeGreaterThan(16 * HOUR);
  });

  it("says only its days, distance and driving when untimed, and where the forecast ends", () => {
    const untimed = tripSummary({ ...input, times: null }, t).lines;
    expect(untimed).toMatchObject({ leaves: "No departure", arrives: null, weather: null });
    expect(untimed.driving).toBe("16 h 0 min");
    const short = hours.map((each, index) => (index === 2 ? [] : each));
    const partial = tripSummary({ ...input, hours: short }, t);
    expect(partial.lines.forecast).toBe("Until Lyon");
    expect(partial.figures.wetSeconds).toBeNull();
  });
});

describe("bestTrips", () => {
  const figures = (over: Partial<TripFigures> = {}): TripFigures => ({
    weather: 1,
    wetSeconds: 0,
    doorSeconds: 10 * 3600,
    drivingSeconds: 8 * 3600,
    days: 1,
    worst: null,
    worstWet: null,
    ...over,
  });
  const report = (label: string, over?: Partial<TripFigures> | null, loading = false) => ({
    label,
    loading,
    figures: over === null ? null : figures(over),
  });

  it("marks nothing where every trip ties, and holds every mark while one loads", () => {
    const tied = { a: report("Trip 1"), b: report("Trip 2") };
    expect(Object.values(bestTrips(tied)).flat()).toEqual([]);
    const loading = { a: report("Trip 1", { days: 2 }), b: report("Trip 2", {}, true) };
    expect(bestTrips(loading).days).toEqual([]);
  });

  it("marks the shorter door to door, a wet drive only 30 minutes drier, and leaves out a trip that can't be measured", () => {
    const marks = bestTrips({
      a: report("Trip 1", { doorSeconds: 9 * 3600, wetSeconds: 40 * 60 }),
      b: report("Trip 2", { wetSeconds: 20 * 60 }),
      c: report("Trip 3", null),
    });
    expect(marks.door).toEqual(["a"]);
    expect(marks.wet).toEqual([]);
    expect(
      bestTrips({ a: report("Trip 1", { wetSeconds: 3600 }), b: report("Trip 2") }).wet,
    ).toEqual(["b"]);
    expect(bestTrips({ a: report("Trip 1", { days: 2 }), c: report("Trip 3", null) }).days).toEqual(
      [],
    );
  });

  it("marks every trip tied on the least, and door to door only as far as it reads", () => {
    const tied = { a: report("Trip 1"), b: report("Trip 2"), c: report("Trip 3", { days: 2 }) };
    expect(bestTrips(tied).days).toEqual(["a", "b"]);
    const dayLong = {
      a: report("Trip 1", { doorSeconds: 27 * 3600 + 10 * 60 }),
      b: report("Trip 2", { doorSeconds: 27 * 3600 + 20 * 60 }),
    };
    expect(bestTrips(dayLong).door).toEqual([]);
  });

  it("marks the weather only where no other trip is about as good", () => {
    expect(
      bestTrips({ a: report("Trip 1", { weather: 1 }), b: report("Trip 2", { weather: 1.05 }) })
        .weather,
    ).toEqual([]);
    expect(
      bestTrips({ a: report("Trip 1", { weather: 0 }), b: report("Trip 2", { weather: 30 }) })
        .weather,
    ).toEqual(["a"]);
  });

  it("names each line's winners above the columns, or nothing", () => {
    const reports = {
      a: report("Trip 1", { days: 2 }),
      b: report("Trip 2", { drivingSeconds: 5 * 3600 }),
    };
    expect(winnersLine(bestTrips(reports), reports, t)).toBe(
      "Least driving: Trip 2 · Fewest days: Trip 2",
    );
    const tied = { a: report("Trip 1"), b: report("Trip 2") };
    expect(winnersLine(bestTrips(tied), tied, t)).toBeNull();
  });
});
