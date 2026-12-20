import type { Translate } from "@/i18n";
import {
  type GraphPoint,
  graphPoints,
  rainScale,
  temperatureScale,
} from "@/trip/route-graph.helpers";
import type { Stop } from "@/trip/stops";
import type { StopTimes, TimelineStop } from "@/trip/timeline";
import { dayBounds } from "@/trip/trip-days.helpers";
import type { TripText } from "@/trip/trip-workspace.helpers";
import { rainAmount, rainText } from "@/weather/describe";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

export type StripText = TripText &
  Translate<
    | "trip.stripSummary"
    | "trip.stripSummaryEven"
    | "trip.stripWettest"
    | "trip.stripWettestSnow"
    | "trip.stripSnowAlso"
    | "trip.stripDry"
    | "trip.stripRainUnknown"
    | "trip.stripUntil"
    | "day.millimetres"
  >;

/** A day's strip in its own units: it stretches to the card's box, so x and y scale apart, and
 * the bars are placed in percent of both, so they stretch with the line whatever the font size. */
export const STRIP = {
  width: 300,
  height: 40,
  temperature: { top: 2, bottom: 22 },
  rain: { top: 26, bottom: 40 },
} as const;

/** How far either side of a lone point its temperature is drawn, as a short level line. */
const LONE_HALF_WIDTH = 8;
const BAR = { share: 0.6, least: 3, most: 12 } as const;
/** The least height of a bar, so a stop with any rain never looks dry beside a wetter one. */
const LEAST_BAR_HEIGHT = 2;

const round = (value: number) => Math.round(value * 10) / 10;
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
const percentOf = (whole: number) => (units: number) => round((units / whole) * 100);
const across = percentOf(STRIP.width);
const down = percentOf(STRIP.height);

type WetPoint = GraphPoint & { rain: number };

const wettestOf = (points: GraphPoint[]) =>
  points.reduce<WetPoint | null>(
    (best, point) =>
      point.rain !== null && rainAmount(point.rain) > 0 && (best === null || point.rain > best.rain)
        ? { ...point, rain: point.rain }
        : best,
    null,
  );

/** The wettest stop's rain, "(snow)" when it falls as snow, or naming the wettest snowy stop
 * besides it, as the strip's hatched bars have no key. */
function wetText(points: GraphPoint[], wettest: WetPoint, t: StripText) {
  const rain = rainText(wettest.rain, t);
  if (wettest.snow) return t("trip.stripWettestSnow", { rain, place: wettest.name });
  const wettestText = t("trip.stripWettest", { rain, place: wettest.name });
  const snowiest = wettestOf(points.filter((point) => point.snow));
  return snowiest
    ? t("trip.stripSnowAlso", { wettest: wettestText, place: snowiest.name })
    : wettestText;
}

/** "8 to 13 °C, 2.4 mm at City 148", "9 °C, dry", "8 to 13 °C, rain unknown", ending "; forecast
 * until Lyon" when the day's last stop (`last`, its index) is past the forecast. */
export function stripSummary(points: GraphPoint[], last: number, t: StripText): string {
  const wettest = wettestOf(points);
  const rain = wettest
    ? wetText(points, wettest, t)
    : points.some((point) => point.rain === null)
      ? t("trip.stripRainUnknown")
      : t("trip.stripDry");
  const temperatures = points.map((point) => Math.round(point.temperature));
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  const summary =
    min === max
      ? t("trip.stripSummaryEven", { value: min, rain })
      : t("trip.stripSummary", { min, max, rain });
  const reached = points.at(-1);
  return reached && reached.index < last
    ? t("trip.stripUntil", { summary, place: reached.name })
    : summary;
}

/**
 * Each day of driving's strip, in `dayBounds` order: its stops' temperature as a line over their
 * rain as bars (placed in percent of the drawing), across the day from leaving to its last arrival,
 * on one scale for every day so a cold day sits low; and its summary. Null for a day with no stop in the forecast. A day after
 * the first leaves out its opening stop, the night before's, whose weather is that day's.
 */
export function dayStrips(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes,
  forecast: { days: Span; hours: TimedWeather[][] },
  t: StripText,
) {
  const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
  const bounds = dayBounds(timeline);
  if (points.length === 0) return bounds.map(() => null);
  const temperature = temperatureScale(points, STRIP.temperature);
  const rain = rainScale(points, STRIP.rain);
  return bounds.map(([first, last], day) => {
    const own = day === 0 ? first : first + 1;
    const dayPoints = points.filter((point) => point.index >= own && point.index <= last);
    if (dayPoints.length === 0) return null;
    const start = (day === 0 ? times.arrivals[first] : times.leaves[first]) ?? 0;
    const end = times.arrivals[last] ?? start;
    const x = (time: number) =>
      end > start ? round(((time - start) / (end - start)) * STRIP.width) : STRIP.width / 2;
    const spots = dayPoints.map((point) => ({
      x: x(point.time),
      y: temperature.y(point.temperature),
    }));
    const [lone] = spots;
    const line =
      spots.length === 1 && lone
        ? [
            { x: clamp(lone.x - LONE_HALF_WIDTH, 0, STRIP.width), y: lone.y },
            { x: clamp(lone.x + LONE_HALF_WIDTH, 0, STRIP.width), y: lone.y },
          ]
        : spots;
    const barWidth = round(
      clamp((STRIP.width / dayPoints.length) * BAR.share, BAR.least, BAR.most),
    );
    const bars = dayPoints.flatMap((point) => {
      if (point.rain === null || rainAmount(point.rain) <= 0) return [];
      const height = down(
        Math.max(round(STRIP.rain.bottom - rain.y(point.rain)), LEAST_BAR_HEIGHT),
      );
      return [
        {
          id: `${point.index}`,
          left: across(clamp(x(point.time) - barWidth / 2, 0, STRIP.width - barWidth)),
          width: across(barWidth),
          // From the rounded height, so every bar's foot is on one line.
          top: round(down(STRIP.rain.bottom) - height),
          height,
          snow: point.snow,
        },
      ];
    });
    return {
      summary: stripSummary(dayPoints, last, t),
      path: line.map((spot, index) => `${index === 0 ? "M" : "L"}${spot.x} ${spot.y}`).join(" "),
      bars,
    };
  });
}

export type DayStripView = NonNullable<ReturnType<typeof dayStrips>[number]>;

/** What stands in for each day's strip where it has none though the forecast is in: none for its
 * past hours, or none yet; null for a day with a strip. */
export function missingStrips(
  strips: (DayStripView | null)[],
  timeline: TimelineStop[],
  times: StopTimes,
  days: Span,
  t: Translate<"trip.past" | "trip.beyond">,
) {
  const bounds = dayBounds(timeline);
  return strips.map((strip, day) => {
    if (strip) return null;
    const last = bounds[day]?.[1];
    const end = last === undefined ? undefined : times.arrivals[last];
    return t(end !== undefined && end < days.from ? "trip.past" : "trip.beyond");
  });
}
