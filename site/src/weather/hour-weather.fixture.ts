import type { TimedWeather } from "@/weather/types";

/** A mild, dry hour at `time`, with `overrides` for what a test is about. */
export const hourWeather = (time: number, overrides: Partial<TimedWeather> = {}): TimedWeather => ({
  time,
  temperature: 10,
  code: 0,
  precipitation: 0,
  precipitationProbability: 5,
  windSpeed: 10,
  windGusts: null,
  humidity: 80,
  ...overrides,
});
