import { describe, expect, it } from "vitest";
import { placeKey } from "@/weather/open-meteo.helpers";
import { dayHours, missingRequests } from "@/weather/route-forecast.helpers";
import type { TimedWeather } from "@/weather/types";

const at = (iso: string) => Date.parse(iso);
const day = (date: string) => at(`${date}T00:00Z`);
const lastHour = (date: string) => at(`${date}T23:00Z`);
const zagreb = { latitude: 45.81, longitude: 15.98 };
const graz = { latitude: 47.07, longitude: 15.44 };
const vienna = { latitude: 48.21, longitude: 16.37 };
const threeDays = { from: day("2026-12-19"), to: lastHour("2026-12-21") };

/** Holds `days` of each place named. */
const holding =
  (held: Map<typeof zagreb, string[]>) =>
  (key: string, start: number): boolean =>
    [...held].some(
      ([place, dates]) => placeKey(place) === key && dates.some((date) => day(date) === start),
    );

describe("missingRequests", () => {
  it("asks every place over every day when nothing is held", () => {
    expect(missingRequests([zagreb, graz], threeDays, () => false)).toEqual([
      { places: [zagreb, graz], days: threeDays },
    ]);
  });

  it("asks held places only the day added, and a new place every day", () => {
    const held = holding(
      new Map([
        [zagreb, ["2026-12-19", "2026-12-20"]],
        [graz, ["2026-12-19", "2026-12-20"]],
      ]),
    );
    expect(missingRequests([zagreb, vienna, graz], threeDays, held)).toEqual([
      { places: [zagreb, graz], days: { from: day("2026-12-21"), to: lastHour("2026-12-21") } },
      { places: [vienna], days: threeDays },
    ]);
  });

  it("asks a place listed twice once, and nothing of a place holding every day", () => {
    const held = holding(new Map([[graz, ["2026-12-19", "2026-12-20", "2026-12-21"]]]));
    expect(missingRequests([zagreb, graz, zagreb], threeDays, held)).toEqual([
      { places: [zagreb], days: threeDays },
    ]);
  });

  it("asks a place lacking two days apart the days between them too", () => {
    const held = holding(new Map([[zagreb, ["2026-12-20"]]]));
    expect(missingRequests([zagreb], threeDays, held)).toEqual([
      { places: [zagreb], days: threeDays },
    ]);
  });
});

describe("dayHours", () => {
  it("keeps only the hours within the UTC day", () => {
    const hour = (iso: string): TimedWeather => ({
      time: at(iso),
      temperature: 0,
      code: 0,
      precipitation: null,
      precipitationProbability: null,
      windSpeed: 0,
      windGusts: null,
      humidity: 80,
    });
    const hours = [
      hour("2026-12-19T23:00Z"),
      hour("2026-12-20T00:00Z"),
      hour("2026-12-20T23:00Z"),
      hour("2026-12-21T00:00Z"),
    ];
    expect(dayHours(hours, day("2026-12-20"))).toEqual([hours[1], hours[2]]);
  });
});
