import { createTranslator } from "next-intl";
import { messages } from "@/i18n/messages";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import { GRAPH_LAYOUT } from "@/trip/graph/graph-layout.helpers";
import type { GraphPoint } from "@/trip/graph/graph-points.helpers";
import type { Stop } from "@/trip/stops/stops";
import { hourWeather } from "@/weather/hour-weather.fixture";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

const NO_PANEL = { titleY: 0, top: 0, bottom: 0 };
export const RAIN = GRAPH_LAYOUT.rain ?? NO_PANEL;
export const TEMPERATURE = GRAPH_LAYOUT.temperature ?? NO_PANEL;

export const t = createTranslator({ locale: "en", messages });
export const ZONE = "UTC";
export const HOUR = 3600;
export const HOUR_MS = HOUR * 1000;
// Sat 19 Dec 2026, 08:00 UTC.
export const DEPARTURE = Date.UTC(2026, 11, 19, 8);

export const point = (overrides: Partial<GraphPoint>): GraphPoint => ({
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

/** The trip's times, its days ending at the `overnights`, and, for each stop, its arrival hour's
 * weather from `at(index)`. */
export function trip(
  stops: Stop[],
  overnights: number[],
  at: (index: number) => Partial<TimedWeather> | null = () => ({}),
  departure = DEPARTURE,
) {
  const timeline = dayTimeline(stops, overnights);
  const times = stopTimes(timeline, departure);
  const days = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 22, 23) };
  const hours = times.arrivals.map((arrival, index) => {
    const overrides = at(index);
    return overrides ? [hourWeather(nearestHour(arrival), overrides)] : [];
  });
  return { timeline, times, forecast: { days, hours } };
}
