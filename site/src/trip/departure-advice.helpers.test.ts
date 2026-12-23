import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import {
  adviceView,
  candidateDepartures,
  departureAdvice,
  forecastEnd,
  hourHazard,
  stopWeights,
} from "@/trip/departure-advice.helpers";
import { dayTimeline, type TimelineStop } from "@/trip/timeline";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });
const ZONE = "Europe/Zagreb";
const HOUR = 3600;
const HOUR_MS = HOUR * 1000;

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

const weather = (time: number, overrides: Partial<TimedWeather> = {}): TimedWeather => ({
  time,
  temperature: 10,
  code: 0,
  precipitation: 0,
  precipitationProbability: 5,
  windSpeed: 10,
  windGusts: null,
  ...overrides,
});

/** A stop every `everyHours` of driving over `hours`, driven without stopping. */
function nonStop(hours: number, everyHours = 1): TimelineStop[] {
  const count = Math.ceil(hours / everyHours) + 1;
  return dayTimeline(
    Array.from({ length: count }, (_, index) => ({
      seconds: Math.min(index * everyHours, hours) * HOUR,
    })),
    [],
  );
}

/** Each stop's hours from `from` to `to`, the weather at each from `at`. */
function forecast(
  stops: number,
  from: number,
  to: number,
  at: (time: number) => Partial<TimedWeather> = () => ({}),
): TimedWeather[][] {
  const hours = Array.from({ length: (to - from) / HOUR_MS + 1 }, (_, index) => {
    const time = from + index * HOUR_MS;
    return weather(time, at(time));
  });
  return Array.from({ length: stops }, () => hours);
}

// As the e2e fixtures: four days from 2026-12-19 (UTC), dry until the 21st, then rain.
const FIRST_HOUR = Date.UTC(2026, 11, 19);
const LAST_HOUR = Date.UTC(2026, 11, 22, 23);
const RAIN_FROM = Date.UTC(2026, 11, 21);
const wetAfterSunday = (time: number): Partial<TimedWeather> =>
  time >= RAIN_FROM ? { code: 63, precipitation: 2.4, precipitationProbability: 85 } : {};
// Sat 19 Dec 2026, 09:00 in Zagreb.
const NOW = Date.UTC(2026, 11, 19, 8);
// The e2e route: 25 h 40 min.
const TRIP_HOURS = 25 + 40 / 60;

describe("hourHazard", () => {
  it("weighs rain by its chance, and by its amount alone when the chance is unknown", () => {
    expect(hourHazard(weather(0, { precipitation: 2.4, precipitationProbability: 50 }))).toBe(1.2);
    expect(hourHazard(weather(0, { precipitation: 2.4, precipitationProbability: null }))).toBe(
      2.4,
    );
    // Past 8 mm an hour counts as 8.
    expect(hourHazard(weather(0, { precipitation: 20, precipitationProbability: 100 }))).toBe(8);
    expect(hourHazard(weather(0))).toBe(0);
    // An unknown amount is never guessed.
    expect(hourHazard(weather(0, { precipitation: null }))).toBeNull();
  });

  it("doubles snow and freezing rain, and adds storms, strong wind and fog", () => {
    const rain = { precipitation: 1, precipitationProbability: 100 };
    expect(hourHazard(weather(0, { ...rain, code: 73 }))).toBe(2);
    expect(hourHazard(weather(0, { ...rain, code: 66 }))).toBe(2);
    expect(hourHazard(weather(0, { ...rain, code: 95 }))).toBe(3);
    expect(hourHazard(weather(0, { ...rain, windSpeed: 60 }))).toBe(2);
    expect(hourHazard(weather(0, { ...rain, windSpeed: 59 }))).toBe(1);
    expect(hourHazard(weather(0, { code: 45 }))).toBe(0.5);
  });
});

describe("stopWeights", () => {
  it("gives each stop half the driving time to the stops either side", () => {
    expect(stopWeights([0, 2 * HOUR, 6 * HOUR])).toEqual([HOUR, 3 * HOUR, 2 * HOUR]);
  });
});

describe("forecastEnd", () => {
  it("is the last hour every stop's answer holds", () => {
    expect(
      forecastEnd([
        [weather(0), weather(HOUR_MS), weather(2 * HOUR_MS)],
        [weather(0), weather(HOUR_MS)],
      ]),
    ).toBe(HOUR_MS);
    expect(forecastEnd([[weather(0)], []])).toBeNull();
  });
});

describe("candidateDepartures", () => {
  it("offers every 2 hours from 06:00 to 20:00 each day, from the next full hour", () => {
    const candidates = candidateDepartures(NOW, Date.UTC(2026, 11, 20, 22));
    // Sat 10:00 to 20:00, then Sun 06:00 to 20:00 (19:00 UTC).
    expect(candidates).toHaveLength(6 + 8);
    expect(candidates[0]).toBe(Date.UTC(2026, 11, 19, 9));
    expect(candidates[6]).toBe(Date.UTC(2026, 11, 20, 5));
    expect(candidates.at(-1)).toBe(Date.UTC(2026, 11, 20, 19));
  });

  it("keeps 06:00 on the viewer's clock on the day the clocks go forward", () => {
    // Sat 27 Mar 2027, 21:00 CET; Sunday starts on summer time.
    const candidates = candidateDepartures(Date.UTC(2027, 2, 27, 20), Date.UTC(2027, 2, 29));
    // 06:00 CEST, not the 05:00 UTC that 24 hours after Saturday's 06:00 CET gives.
    expect(candidates[0]).toBe(Date.UTC(2027, 2, 28, 4));
  });
});

describe("departureAdvice", () => {
  const timeline = nonStop(TRIP_HOURS);
  const hours = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, wetAfterSunday);
  const sunday = Date.UTC(2026, 11, 20, 11);

  it("advises the first departure that stays dry, and ranks the one set worse", () => {
    const advice = departureAdvice({ timeline, hours, departure: sunday, now: NOW });
    // Every Saturday departure arrives by Sunday 20:40 UTC, all dry: the first wins the tie.
    expect(advice.best).toEqual({ at: Date.UTC(2026, 11, 19, 9), score: 0 });
    expect(advice.current).toMatchObject({ kind: "ranked", at: sunday });
    expect(advice.current?.kind === "ranked" && advice.current.rank).toBeGreaterThan(6);
    expect(advice.asGood).toBe(false);
    // The best of Sunday and of Monday; Tuesday's trips end past the forecast.
    expect(advice.others.map((other) => new Date(other.at).getUTCDate())).toEqual([20, 21]);
  });

  it("scores the stops by the driving time each stands for, per hour", () => {
    // Two stops 4 h apart and one 1 h on: the middle stands for 2.5 h of the 5.
    const uneven = dayTimeline([{ seconds: 0 }, { seconds: 4 * HOUR }, { seconds: 5 * HOUR }], []);
    const rainy = forecast(3, FIRST_HOUR, LAST_HOUR);
    rainy[1] =
      rainy[1]?.map((hour) => ({ ...hour, precipitation: 1, precipitationProbability: null })) ??
      [];
    const advice = departureAdvice({ timeline: uneven, hours: rainy, departure: null, now: NOW });
    expect(advice.best?.score).toBeCloseTo(2.5 / 5);
  });

  it("keeps only departures whose whole trip, driven by its days, the forecast holds", () => {
    const short = forecast(timeline.length, FIRST_HOUR, Date.UTC(2026, 11, 20, 12));
    const advice = departureAdvice({ timeline, hours: short, departure: null, now: NOW });
    // Only Saturday 10:00 (09:00 UTC) arrives by Sunday 12:00 UTC.
    expect(advice.best?.at).toBe(Date.UTC(2026, 11, 19, 9));
    expect(advice.others).toEqual([]);

    // Driven 8 h a day, the same trip takes days, past the whole forecast.
    const byDay = dayTimeline(timeline, [8, 16, 24]);
    const daily = departureAdvice({ timeline: byDay, hours: short, departure: null, now: NOW });
    expect(daily.best).toBeNull();
  });

  it("drives each later day at its own time of day, whichever departure is scored", () => {
    // 16 h, then the rest the next day: leaving Sat 10:00, day 2 leaves Sun 10:00 and stays
    // dry, but at 23:00 it runs into Monday's rain.
    const twoDays = dayTimeline(timeline, [16]);
    const saturday = Date.UTC(2026, 11, 19, 9);
    const scoreOf = (leaveAt: (string | null)[]) => {
      const advice = departureAdvice({
        timeline: twoDays,
        hours,
        departure: saturday,
        now: NOW,
        leaveAt,
      });
      return advice.current?.kind === "ranked" ? advice.current.score : null;
    };
    expect(scoreOf([])).toBe(0);
    expect(scoreOf(["23:00"])).toBeGreaterThan(0);
  });

  it("calls the departure set as good when the best is under 0.5 or 20% better", () => {
    const even = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, () => ({
      precipitation: 0.3,
      precipitationProbability: null,
    }));
    expect(departureAdvice({ timeline, hours: even, departure: sunday, now: NOW }).asGood).toBe(
      true,
    );
    // 6 mm before Monday, 8 after: Sunday's trip scores about 7, a point worse than Saturday's
    // 6, yet within 20%.
    const heavy = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, (time) => ({
      precipitation: time >= RAIN_FROM ? 8 : 6,
      precipitationProbability: null,
    }));
    const advice = departureAdvice({ timeline, hours: heavy, departure: sunday, now: NOW });
    expect(advice.current?.kind === "ranked" && advice.current.score).toBeGreaterThan(6.5);
    expect(advice.asGood).toBe(true);
  });

  it("never calls the departure set as good when its weather reads worse than the best's", () => {
    // 0.45 mm an hour from Monday on: "Some bad weather", against Saturday's "Little or no".
    const damp = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, (time) =>
      time >= RAIN_FROM ? { precipitation: 0.45, precipitationProbability: null } : {},
    );
    const late = Date.UTC(2026, 11, 21, 5);
    const advice = departureAdvice({ timeline, hours: damp, departure: late, now: NOW });
    expect(advice.best?.score).toBe(0);
    expect(advice.current?.kind === "ranked" && advice.current.score).toBeCloseTo(0.45);
    expect(advice.asGood).toBe(false);

    // 0.6 against 0.2 both read as some bad weather, and 0.4 apart.
    const mixed = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, (time) => ({
      precipitation: time >= RAIN_FROM ? 0.6 : 0.2,
      precipitationProbability: null,
    }));
    expect(departureAdvice({ timeline, hours: mixed, departure: late, now: NOW }).asGood).toBe(
      true,
    );
  });

  it("ranks a departure set later in the current hour, but not one already past", () => {
    // 09:45 in Zagreb, with the clock at 09:00.
    const soon = NOW + 45 * 60_000;
    const advice = departureAdvice({ timeline, hours, departure: soon, now: NOW });
    expect(advice.current).toMatchObject({ kind: "ranked", at: soon, rank: 1, of: 23 });
    const past = departureAdvice({ timeline, hours, departure: NOW - 60_000, now: NOW });
    expect(past.current).toBeNull();
  });

  it("compares from the moment asked, not from when the trip was opened", () => {
    // 09:30 was set with the trip opened at 09:00; asked at 09:40 it has passed.
    const set = NOW + 30 * 60_000;
    const asked = departureAdvice({ timeline, hours, departure: set, now: NOW + 40 * 60_000 });
    expect(asked.current).toBeNull();
    // Asked at 10:05, the 10:00 departure has passed too: the first offered is 12:00.
    const later = departureAdvice({ timeline, hours, departure: null, now: NOW + 65 * 60_000 });
    expect(later.best?.at).toBe(Date.UTC(2026, 11, 19, 11));
  });

  it("says so when no trip fits within the forecast", () => {
    const oneDay = forecast(timeline.length, FIRST_HOUR, Date.UTC(2026, 11, 19, 23));
    const advice = departureAdvice({ timeline, hours: oneDay, departure: sunday, now: NOW });
    expect(advice.best).toBeNull();
    expect(advice.current).toEqual({ kind: "beyond" });
    expect(adviceView(advice, t)).toEqual({ sentence: t("trip.adviceNone"), options: [] });
  });

  it("says the forecast is missing, not outlasted, when a stop's answer holds no hours", () => {
    const gap = hours.map((stop, index) => (index === 1 ? [] : stop));
    const advice = departureAdvice({ timeline, hours: gap, departure: sunday, now: NOW });
    expect(advice).toMatchObject({ best: null, current: null, unforecast: true });
    expect(adviceView(advice, t)).toEqual({ sentence: t("trip.adviceUnforecast"), options: [] });
  });

  it("gives a departure whose trip outlasts the forecast no rank, still offering others", () => {
    const late = Date.UTC(2026, 11, 22, 11);
    const advice = departureAdvice({ timeline, hours, departure: late, now: NOW });
    expect(advice.current).toEqual({ kind: "beyond" });
    expect(advice.asGood).toBe(false);
    const view = adviceView(advice, t, ZONE);
    expect(view.sentence).toBe(
      "Your departure's trip runs past the forecast, so it can't be compared. Leaving Sat, Dec 19 at 10:00 gives the best weather on the way.",
    );
    expect(view.options).toHaveLength(3);
  });

  it("gives a departure reaching an hour without its rain amount no rank, unlike beyond", () => {
    const unknownTuesday = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, (time) =>
      time >= Date.UTC(2026, 11, 22) ? { precipitation: null } : wetAfterSunday(time),
    );
    const monday = Date.UTC(2026, 11, 21, 11);
    const advice = departureAdvice({
      timeline,
      hours: unknownTuesday,
      departure: monday,
      now: NOW,
    });
    expect(advice.current).toEqual({ kind: "weatherUnknown" });
    expect(advice.best?.at).toBe(Date.UTC(2026, 11, 19, 9));
    expect(adviceView(advice, t, ZONE).sentence).toBe(
      "Your departure's trip reaches an hour the forecast is incomplete for, so it can't be compared. Leaving Sat, Dec 19 at 10:00 gives the best weather on the way.",
    );

    const unknown = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, () => ({
      precipitation: null,
    }));
    const none = departureAdvice({ timeline, hours: unknown, departure: null, now: NOW });
    expect(none).toMatchObject({ best: null, weatherUnknown: true });
    expect(adviceView(none, t)).toEqual({
      sentence: t("trip.adviceNoneWeatherUnknown"),
      options: [],
    });
  });

  it("tells an hour left out within the forecast from one past its end", () => {
    // The answer leaves out Monday 12:00 UTC at every stop, as it does an hour without a
    // temperature or weather code.
    const gap = Date.UTC(2026, 11, 21, 12);
    const holed = hours.map((stop) => stop.filter((hour) => hour.time !== gap));
    const monday = Date.UTC(2026, 11, 21, 11);
    const advice = departureAdvice({ timeline, hours: holed, departure: monday, now: NOW });
    expect(advice.current).toEqual({ kind: "weatherUnknown" });
    expect(advice.weatherUnknown).toBe(true);
    // Saturday's trips end before the gap, so they are still compared.
    expect(advice.best?.at).toBe(Date.UTC(2026, 11, 19, 9));

    // Past the last hour is still beyond, whatever else the trip reaches.
    const late = Date.UTC(2026, 11, 22, 11);
    expect(departureAdvice({ timeline, hours: holed, departure: late, now: NOW }).current).toEqual({
      kind: "beyond",
    });
  });

  it("gives a trip without a departure the advice, with no rank", () => {
    const advice = departureAdvice({ timeline, hours, departure: null, now: NOW });
    expect(advice.current).toBeNull();
    expect(adviceView(advice, t, ZONE).sentence).toBe(
      "Leaving Sat, Dec 19 at 10:00 gives the best weather on the way.",
    );
  });
});

describe("adviceView", () => {
  it("lists the best, then each other day's best, marking the departure set", () => {
    const timeline = nonStop(TRIP_HOURS);
    const hours = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, wetAfterSunday);
    const saturday = Date.UTC(2026, 11, 19, 9);
    const advice = departureAdvice({ timeline, hours, departure: saturday, now: NOW });
    const view = adviceView(advice, t, ZONE);
    expect(view.sentence).toBe(
      "Your departure, Sat, Dec 19 at 10:00, gives the best weather on the way of the 22 compared.",
    );
    expect(view.options.map((option) => [option.when, option.current])).toEqual([
      ["Sat, Dec 19 at 10:00", true],
      ["Sun, Dec 20 at 06:00", false],
      ["Mon, Dec 21 at 06:00", false],
    ]);
    expect(view.options[0]?.verdict).toBe("Little or no bad weather");
    expect(view.options[2]?.verdict).toBe("Bad weather much of the way");
    expect(view.options[1]?.leaveLabel).toBe("Leave Sun, Dec 20 at 06:00");
  });

  it("says a departure tied with the best is about as good, naming the best", () => {
    const timeline = nonStop(TRIP_HOURS);
    const hours = forecast(timeline.length, FIRST_HOUR, LAST_HOUR, wetAfterSunday);
    const noon = Date.UTC(2026, 11, 19, 11);
    const advice = departureAdvice({ timeline, hours, departure: noon, now: NOW });
    expect(adviceView(advice, t, ZONE).sentence).toBe(
      "Your departure is about as good as the best, leaving Sat, Dec 19 at 10:00; it ranks 2 of 22.",
    );
  });
});
