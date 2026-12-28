import type { Translate } from "@/i18n";
import { clockTime } from "@/i18n/format";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import { dayBounds } from "@/trip/days/trip-days.helpers";
import { type GraphPoint, graphPoints } from "@/trip/graph/graph-points.helpers";
import { rainScale, temperatureScale } from "@/trip/graph/graph-scales.helpers";
import { type Stop, weatherAt } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import { rainAmount, rainText } from "@/weather/describe";
import { HIGHLIGHTS, type Highlight, highlightsOf } from "@/weather/highlights";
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
    | "trip.beyond"
    | "day.millimetres"
    | "day.degrees"
  >;

/** A day's strip in its own units: it stretches to the card's box, so x and y scale apart, and
 * the bars are placed in percent of both, so they stretch with the line whatever the font size. */
export const STRIP = {
  width: 300,
  height: 40,
  temperature: { top: 6, bottom: 22 },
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

/** The ticked kinds an hour brings, in `HIGHLIGHTS` order. */
const kindsMet = (found: readonly Highlight[], ticked: readonly Highlight[]) =>
  HIGHLIGHTS.filter((type) => found.includes(type) && ticked.includes(type));

/** A run centred past the strip's middle lines its icons up from its right, so up to six icons
 * stay inside a phone's strip whichever end the run is near. */
const ICONS_FROM_RIGHT = 50;

type MarkedStop = { index: number; left: number; width: number; kinds: Highlight[] };

/** Stops one after another in the trip, each in weather ticked, as one band naming every kind
 * met in it, so a stretch of rain reads as one stretch. */
function markRuns(stops: MarkedStop[]) {
  const runs: (MarkedStop & { last: number })[] = [];
  for (const stop of stops) {
    if (stop.kinds.length === 0) continue;
    const run = runs.at(-1);
    if (run && run.last === stop.index - 1) {
      run.width = round(stop.left + stop.width - run.left);
      run.kinds = HIGHLIGHTS.filter(
        (type) => run.kinds.includes(type) || stop.kinds.includes(type),
      );
      run.last = stop.index;
    } else runs.push({ ...stop, last: stop.index });
  }
  return runs.map(({ index, left, width, kinds }) => ({
    id: `${index}`,
    left,
    width,
    kinds,
    fromRight: left + width / 2 > ICONS_FROM_RIGHT,
  }));
}

/** A day's bars' width, narrower the more stops share the strip. */
const barWidthOf = (count: number) =>
  round(clamp((STRIP.width / Math.max(count, 1)) * BAR.share, BAR.least, BAR.most));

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
 * on one scale for every day so a cold day sits low; and its summary. A day after the first
 * leaves out its opening stop, the night before's, whose arrival belongs to the day before.
 * `marks` are the runs of stops bringing weather `ticked`, each with the kinds met in it; a later
 * day's opening stop is marked at its start when the hour it is left brings some, as its row is.
 * A day with no stop of its own in the forecast is null, or, when its opening stop is marked, a strip of that mark alone saying the rest has no forecast yet, so
 * every highlighted row has its mark.
 */
export function dayStrips(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes,
  forecast: { days: Span; hours: TimedWeather[][] },
  t: StripText,
  ticked: readonly Highlight[] = [],
  /** Each stop's own zone, whose clock the strip's ends are told by; `timeZone`, the start's, where
   * not known. */
  zones: (string | null)[] = [],
  timeZone?: string,
) {
  const clock = (time: number, index: number) => clockTime(time, zones[index] ?? timeZone);
  const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
  const bounds = dayBounds(timeline);
  // No scale without a point: a strip of an opening stop's mark alone needs none.
  const scales =
    points.length > 0
      ? {
          temperature: temperatureScale(points, STRIP.temperature),
          rain: rainScale(points, STRIP.rain),
        }
      : null;
  return bounds.map(([first, last], day) => {
    const own = day === 0 ? first : first + 1;
    const dayPoints = points.filter((point) => point.index >= own && point.index <= last);
    const leaving = day === 0 ? undefined : times.leaves[first];
    const morning =
      leaving == null ? null : weatherAt(forecast.hours[first] ?? [], leaving, forecast.days);
    const barWidth = barWidthOf(dayPoints.length);
    const opening: MarkedStop[] =
      morning?.status === "found"
        ? [
            {
              index: first,
              left: 0,
              width: across(barWidth),
              kinds: kindsMet(highlightsOf(morning.weather), ticked),
            },
          ]
        : [];
    if (dayPoints.length === 0 || !scales) {
      const marks = markRuns(opening);
      return marks.length > 0
        ? { summary: t("trip.beyond"), path: "", bars: [], marks, axes: null }
        : null;
    }
    const start = (day === 0 ? times.arrivals[first] : times.leaves[first]) ?? 0;
    const end = times.arrivals[last] ?? start;
    const x = (time: number) =>
      end > start ? round(((time - start) / (end - start)) * STRIP.width) : STRIP.width / 2;
    const spots = dayPoints.map((point) => ({
      x: x(point.time),
      y: scales.temperature.y(point.temperature),
    }));
    const [lone] = spots;
    const line =
      spots.length === 1 && lone
        ? [
            { x: clamp(lone.x - LONE_HALF_WIDTH, 0, STRIP.width), y: lone.y },
            { x: clamp(lone.x + LONE_HALF_WIDTH, 0, STRIP.width), y: lone.y },
          ]
        : spots;
    const leftOf = (time: number) =>
      across(clamp(x(time) - barWidth / 2, 0, STRIP.width - barWidth));
    const marks = markRuns([
      ...opening,
      ...dayPoints.map((point) => ({
        index: point.index,
        left: leftOf(point.time),
        width: across(barWidth),
        kinds: kindsMet(point.highlights, ticked),
      })),
    ]);
    const bars = dayPoints.flatMap((point) => {
      if (point.rain === null || rainAmount(point.rain) <= 0) return [];
      const height = down(
        Math.max(round(STRIP.rain.bottom - scales.rain.y(point.rain)), LEAST_BAR_HEIGHT),
      );
      return [
        {
          id: `${point.index}`,
          left: leftOf(point.time),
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
      axes: {
        from: clock(start, first),
        to: clock(end, last),
        // Temperature on the left and rain on the right, as their figures are too close to share a side.
        ticks: [
          {
            id: "warmest",
            side: "left" as const,
            top: down(STRIP.temperature.top),
            text: t("day.degrees", { value: scales.temperature.top }),
          },
          {
            id: "coldest",
            side: "left" as const,
            top: down(STRIP.temperature.bottom),
            text: t("day.degrees", { value: scales.temperature.bottom }),
          },
          {
            id: "wettest",
            side: "right" as const,
            top: down(STRIP.rain.top),
            text: t("day.millimetres", { value: scales.rain.top }),
          },
        ],
      },
      path: line.map((spot, index) => `${index === 0 ? "M" : "L"}${spot.x} ${spot.y}`).join(" "),
      bars,
      marks,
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
