import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import { dayStrips, missingStrips, STRIP, stripSummary } from "@/trip/day-strip.helpers";
import type { GraphPoint } from "@/trip/route-graph.helpers";
import type { Stop } from "@/trip/stops";
import { dayTimeline, stopTimes } from "@/trip/timeline";
import type { Highlight } from "@/weather/highlights";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });
const HOUR = 3600;
// Sat 19 Dec 2026, 08:00 UTC.
const DEPARTURE = Date.UTC(2026, 11, 19, 8);

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => vi.unstubAllEnvs());

/** A stop every hour of driving, `count` in all. */
function hourlyStops(count: number): Stop[] {
  const kind = (index: number): Stop["kind"] =>
    index === 0 ? "start" : index === count - 1 ? "end" : "town";
  return Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    kind: kind(index),
    name: index === 0 ? "Zagreb" : index === count - 1 ? "Lisbon" : `Town ${index}`,
    countryCode: "HR",
    latitude: 0,
    longitude: 0,
    km: index * 100,
    seconds: index * HOUR,
    altitude: null,
  }));
}

/** Seven stops, 3 h a day: day 1 is stops 0–3, day 2 opens at the night's stop 3 and ends at 6.
 * `at(index)` gives a stop's weather on arrival, null for none; `leaving(index)` the night's
 * stop's when it is left the next morning, null for none. */
function strips(
  at: (index: number) => Partial<TimedWeather> | null = () => ({}),
  ticked: readonly Highlight[] = [],
  leaving: (index: number) => Partial<TimedWeather> | null = () => null,
) {
  const stops = hourlyStops(7);
  const timeline = dayTimeline(stops, [3]);
  const times = stopTimes(timeline, DEPARTURE);
  const days = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 22, 23) };
  const hour = (instant: number, overrides: Partial<TimedWeather>): TimedWeather => ({
    time: nearestHour(instant),
    temperature: 10,
    code: 0,
    precipitation: 0,
    precipitationProbability: 5,
    windSpeed: 10,
    windGusts: null,
    ...overrides,
  });
  const hours = times.arrivals.map((arrival, index) => {
    const onArrival = at(index);
    const leaves = times.leaves[index];
    const onLeaving = leaves == null ? null : leaving(index);
    return [
      ...(onArrival ? [hour(arrival, onArrival)] : []),
      ...(leaves != null && onLeaving ? [hour(leaves, onLeaving)] : []),
    ];
  });
  return dayStrips(stops, timeline, times, { days, hours }, t, ticked);
}

const point = (overrides: Partial<GraphPoint>): GraphPoint => ({
  index: 0,
  name: "Zagreb",
  time: DEPARTURE,
  rain: 0,
  chance: 0,
  temperature: 10,
  snow: false,
  code: 0,
  highlights: [],
  ...overrides,
});

/** The y of each spot on a path's line. */
const lineYs = (path: string) =>
  [...path.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
const lineXs = (path: string) => [...path.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));

describe("dayStrips", () => {
  it("draws every day on one scale, so a cold day's line sits low", () => {
    const [warm, cold] = strips((index) => ({ temperature: index <= 3 ? 20 : 2 }));
    expect(warm && cold).toBeTruthy();
    const warmY = lineYs(warm?.path ?? "");
    const coldY = lineYs(cold?.path ?? "");
    expect(Math.max(...warmY)).toBeLessThan(Math.min(...coldY));
    expect(Math.min(...warmY)).toBeGreaterThanOrEqual(STRIP.temperature.top);
    expect(Math.max(...coldY)).toBeLessThanOrEqual(STRIP.temperature.bottom);
  });

  it("spans each day across the strip, from leaving to its last arrival", () => {
    const [first, second] = strips();
    expect(lineXs(first?.path ?? "")).toEqual([0, 100, 200, 300]);
    // Day 2 leaves the night's stop, whose weather is day 1's: its own stops start an hour in.
    expect(lineXs(second?.path ?? "")).toEqual([100, 200, 300]);
  });

  it("leaves a later day's opening night stop to the day before", () => {
    const [first, second] = strips((index) => ({ precipitation: index === 3 ? 2.4 : 0 }));
    expect(first?.bars.map((bar) => bar.id)).toEqual(["3"]);
    expect(second?.bars).toEqual([]);
    expect(first?.summary).toBe("10 °C, 2.4 mm at Town 3");
    expect(second?.summary).toBe("10 °C, dry");
  });

  it("draws a day with one stop in the forecast as a short level line", () => {
    const [, second] = strips((index) =>
      index === 4 ? { temperature: 5 } : index < 4 ? {} : null,
    );
    const ys = lineYs(second?.path ?? "");
    expect(ys).toHaveLength(2);
    expect(ys[0]).toBe(ys[1]);
    expect(second?.summary).toBe("5 °C, dry; forecast until Town 4");
  });

  it("gives no strip to a day past the forecast", () => {
    expect(strips((index) => (index <= 3 ? {} : null))[1]).toBeNull();
    expect(strips(() => null)).toEqual([null, null]);
  });

  it("says why a day has no strip, by whether it ends before the forecast starts", () => {
    const timeline = dayTimeline(hourlyStops(7), [3]);
    const times = stopTimes(timeline, DEPARTURE);
    const [first] = strips((index) => (index <= 3 ? {} : null));
    const ahead = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 19, 23) };
    expect(missingStrips([first ?? null, null], timeline, times, ahead, t)).toEqual([
      null,
      "No forecast yet",
    ]);
    const later = { from: Date.UTC(2026, 11, 21), to: Date.UTC(2026, 11, 22, 23) };
    expect(missingStrips([null, null], timeline, times, later, t)).toEqual([
      "No forecast for past hours",
      "No forecast for past hours",
    ]);
  });

  it("flags snow on its bars", () => {
    const [first] = strips((index) => (index === 2 ? { precipitation: 1.2, code: 73 } : {}));
    expect(first?.bars).toEqual([expect.objectContaining({ id: "2", snow: true })]);
    expect(first?.summary).toBe("10 °C, 1.2 mm (snow) at Town 2");
  });

  it("draws every day's rain on one scale, so a day's light rain stays short", () => {
    const [light, heavy] = strips((index) => ({
      precipitation: index === 2 ? 2 : index === 5 ? 8 : 0,
    }));
    const [lightBar] = light?.bars ?? [];
    const [heavyBar] = heavy?.bars ?? [];
    expect(lightBar && heavyBar && lightBar.height < heavyBar.height).toBe(true);
    expect(heavyBar && heavyBar.top + heavyBar.height).toBeCloseTo(100);
  });

  it("places bars in percent of the drawing's height, so they stay on the line's scale", () => {
    const [first] = strips((index) => ({ precipitation: index === 1 ? 5 : index === 2 ? 10 : 0 }));
    const bar = (id: string) => first?.bars.find((each) => each.id === id);
    // 10 mm is the scale's top: its bar fills the rain band, 26 to 40 of the drawing's 40 units.
    expect(bar("2")).toMatchObject({ top: 65, height: 35 });
    expect(bar("1")).toMatchObject({ top: 82.5, height: 17.5 });
  });

  it("gives any rain a visible bar beside much more", () => {
    const [first] = strips((index) => ({
      precipitation: index === 1 ? 0.1 : index === 2 ? 80 : 0,
    }));
    const drizzle = first?.bars.find((bar) => bar.id === "1");
    expect(drizzle?.height).toBe(5);
    expect(drizzle && drizzle.top + drizzle.height).toBeCloseTo(100);
  });

  it("keeps every bar and the line inside the drawing, at both ends of the day", () => {
    const all = strips((index) => ({ precipitation: 3, temperature: index * 10 - 30 }));
    for (const strip of all) {
      for (const bar of strip?.bars ?? []) {
        expect(bar.left).toBeGreaterThanOrEqual(0);
        expect(bar.left + bar.width).toBeLessThanOrEqual(100);
        expect(bar.top).toBeGreaterThanOrEqual((STRIP.rain.top / STRIP.height) * 100);
        expect(bar.top + bar.height).toBeLessThanOrEqual(100);
      }
      for (const x of lineXs(strip?.path ?? "")) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(STRIP.width);
      }
      for (const y of lineYs(strip?.path ?? "")) {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(STRIP.height);
      }
    }
  });
});

describe("dayStrips' highlights", () => {
  const ids = (marks: { id: string }[] | undefined) => marks?.map((mark) => mark.id);

  it("marks a stop in weather ticked though it has no rain to draw", () => {
    const [first] = strips((index) => (index === 2 ? { code: 45 } : {}), ["fog"]);
    expect(ids(first?.marks)).toEqual(["2"]);
    expect(first?.bars).toEqual([]);
  });

  it("colours a ticked wet stop's bar and marks it at the bar's place", () => {
    const wet = (index: number) => (index === 2 ? { code: 61, precipitation: 2 } : {});
    const [first] = strips(wet, ["rain"]);
    const [bar] = first?.bars ?? [];
    expect(bar).toMatchObject({ id: "2", highlighted: true });
    expect(first?.marks).toEqual([{ id: "2", left: bar?.left, width: bar?.width }]);

    const [unticked] = strips(wet, ["snow"]);
    expect(unticked?.bars).toEqual([expect.objectContaining({ id: "2", highlighted: false })]);
    expect(unticked?.marks).toEqual([]);
    expect(strips(wet)[0]?.marks).toEqual([]);
  });

  it("colours a bar only for its own kind ticked, rain or the hatched snow", () => {
    const showery = (index: number) =>
      index === 2 ? { code: 80, precipitation: 2, windGusts: 70 } : {};
    const snowy = (index: number) => (index === 2 ? { code: 73, precipitation: 2 } : {});
    const barOf = (all: ReturnType<typeof strips>) => all[0]?.bars[0];
    expect(barOf(strips(showery, ["wind"]))).toMatchObject({ snow: false, highlighted: false });
    expect(strips(showery, ["wind"])[0]?.marks).toHaveLength(1);
    expect(barOf(strips(showery, ["rain"]))).toMatchObject({ snow: false, highlighted: true });
    expect(barOf(strips(snowy, ["snow"]))).toMatchObject({ snow: true, highlighted: true });
    expect(barOf(strips(snowy, ["rain"]))).toMatchObject({ snow: true, highlighted: false });
  });

  it("marks a later day's opening stop at its start by the hour it is left", () => {
    const foggyMorning = strips(
      () => ({}),
      ["fog"],
      (index) => (index === 3 ? { code: 45 } : {}),
    );
    expect(ids(foggyMorning[0]?.marks)).toEqual([]);
    expect(foggyMorning[1]?.marks).toEqual([{ id: "3", left: 0, width: expect.any(Number) }]);

    const foggyEvening = strips(
      (index) => (index === 3 ? { code: 45 } : {}),
      ["fog"],
      () => ({}),
    );
    expect(ids(foggyEvening[0]?.marks)).toEqual(["3"]);
    expect(ids(foggyEvening[1]?.marks)).toEqual([]);
  });

  it("draws only the opening stop's mark, saying no forecast yet, on a day past the forecast", () => {
    const foggyMorning = (index: number) => (index === 3 ? { code: 45 } : {});
    const leavingOnly = {
      summary: "No forecast yet",
      path: "",
      bars: [],
      marks: [{ id: "3", left: 0, width: expect.any(Number) }],
    };
    const firstDayOnly = (index: number) => (index <= 3 ? {} : null);
    expect(strips(firstDayOnly, ["fog"], foggyMorning)[1]).toEqual(leavingOnly);
    expect(strips(() => null, ["fog"], foggyMorning)).toEqual([null, leavingOnly]);
    expect(strips(firstDayOnly, ["rain"], foggyMorning)[1]).toBeNull();
  });
});

describe("stripSummary", () => {
  it("tells the range of degrees and the wettest stop", () => {
    const points = [
      point({ temperature: 7.6 }),
      point({ index: 1, name: "Milan", temperature: 12.8, rain: 2.4 }),
      point({ index: 2, name: "Lyon", rain: 0.6 }),
    ];
    expect(stripSummary(points, 2, t)).toBe("8 to 13 °C, 2.4 mm at Milan");
    const frozen = points.map((each) => ({ ...each, temperature: each.temperature - 15 }));
    expect(stripSummary(frozen, 2, t)).toBe("-7 to -2 °C, 2.4 mm at Milan");
  });

  it("names snow, at the wettest stop or beside it", () => {
    const brenner = point({ rain: 3, snow: true, name: "Brenner" });
    const milan = (rain: number) => point({ index: 1, name: "Milan", rain });
    expect(stripSummary([brenner, milan(1)], 1, t)).toBe("10 °C, 3 mm (snow) at Brenner");
    expect(stripSummary([brenner, milan(5)], 1, t)).toBe("10 °C, 5 mm at Milan, snow at Brenner");
  });

  it("tells one value when every stop rounds to the same degree, dry when no rain", () => {
    expect(
      stripSummary([point({ temperature: 9.2 }), point({ index: 1, temperature: 8.6 })], 1, t),
    ).toBe("9 °C, dry");
  });

  it("never says dry while a stop's rain amount is unknown", () => {
    const points = [point({ temperature: 8 }), point({ index: 1, temperature: 13, rain: null })];
    expect(stripSummary(points, 1, t)).toBe("8 to 13 °C, rain unknown");
  });

  it("says where the forecast stops when it ends partway through the day", () => {
    const points = [point({ temperature: 8 }), point({ index: 1, name: "Lyon", temperature: 13 })];
    expect(stripSummary(points, 3, t)).toBe("8 to 13 °C, dry; forecast until Lyon");
  });
});
