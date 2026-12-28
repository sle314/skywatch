import { describe, expect, it } from "vitest";
import type { TownOpening } from "@/forecast/town-dialog.helpers";
import { laterDate } from "@/i18n/format";
import { townDaysView } from "@/trip/stops/town-days.helpers";
import type { DayForecast, HourForecast } from "@/weather/types";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join("|")}` : key;
const calm: HourForecast = {
  hour: 0,
  temperature: 10,
  feelsLike: 9,
  dewPoint: 5,
  code: 0,
  humidity: 70,
  precipitationProbability: 0,
  precipitation: 0,
  windSpeed: 5,
  windGusts: 10,
  windDirection: 180,
  pressure: 1015,
  cloudCover: 0,
  visibility: 20,
  uvIndex: 0,
};
const days: DayForecast[] = Array.from({ length: 4 }, (_, index) => ({
  date: laterDate("2026-12-19", index),
  periods: [],
  hours: Array.from({ length: 24 }, (_, hour) => ({ ...calm, hour })),
}));
const done = {
  status: "done",
  value: { utcOffsetSeconds: 0, timeZone: "UTC", days },
} as const;
const arriving = (at: string): TownOpening => ({
  place: { id: "38.7,-9.1", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 },
  km: 100,
  kmMark: false,
  timed: true,
  marks: [{ kind: "arrive", at: Date.parse(at) }],
  date: null,
  reach: null,
  opener: null,
});

describe("townDaysView", () => {
  it("opens on the arrival day, today first, and on the last day for an arrival past the forecast", () => {
    const view = townDaysView(done, arriving("2026-12-21T12:28:00Z"), "UTC", t);
    expect(view.start).toBe(2);
    expect(view.startKey).toBe("38.7,-9.1|2026-12-21");
    expect(view.cards?.[2]?.label).toContain("town.arrive:12:28");
    expect(view.cards?.map((card) => card.today)).toEqual([true, false, false, false]);
    expect(view.cards?.[0]?.label).toMatch(/^trip\.townDayToday:forecast\.openDay/);
    expect(view.lines).toEqual([]);

    const past = townDaysView(done, arriving("2026-12-24T12:00:00Z"), "UTC", t);
    expect(past.start).toBe(3);
    expect(past.startKey).toBe("38.7,-9.1|2026-12-22");
    expect(past.lines).toEqual([expect.stringContaining("town.pastForecast")]);

    expect(townDaysView(done, arriving("2026-12-17T12:00:00Z"), "UTC", t).start).toBe(0);
  });
});
