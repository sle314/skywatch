import type { Translate } from "@/i18n";
import { clockTime, instantDate, instantDay, instantWeekday, laterDate } from "@/i18n/format";
import { type Stop, weatherAt } from "@/trip/stops";
import type { StopTimes, TimelineStop } from "@/trip/timeline";
import { departureInstant } from "@/trip/trip-url";
import { stopName, type TripText } from "@/trip/trip-workspace.helpers";
import { conditionKind } from "@/weather/conditions";
import { chanceMark, conditionText, rainAmount, rainText } from "@/weather/describe";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

export type GraphText = TripText &
  Translate<
    | "trip.graphWettest"
    | "trip.graphDry"
    | "trip.graphNoRain"
    | "trip.graphSummary"
    | "trip.graphSummaryEven"
    | "trip.graphSummaryUntil"
    | "trip.graphSummaryEvenUntil"
    | "trip.graphWhen"
  >;

/** A stop the forecast answered for: where and when, and the weather then. */
export interface GraphPoint {
  /** The stop's index in the trip. */
  index: number;
  name: string;
  time: number;
  rain: number;
  chance: number;
  temperature: number;
  snow: boolean;
  code: number;
}

/** The drawing's size in SVG units; it scales to the width it is given. */
export const GRAPH = {
  width: 720,
  height: 240,
  left: 48,
  right: 12,
  dayRow: 12,
  temperatureTitle: 32,
  temperatureTop: 40,
  temperatureBottom: 120,
  rainTitle: 138,
  rainTop: 146,
  rainBottom: 204,
  townTick: 208,
  townName: 219,
  townTime: 231,
} as const;

const PLOT_WIDTH = GRAPH.width - GRAPH.left - GRAPH.right;
/** Each night's band, as a share of the plot; nights never take more than half of it. */
const NIGHT_SHARE = 0.04;
const MAX_NIGHTS_SHARE = 0.5;
/** Tops for the rain panel, the least first so a drizzle doesn't fill it; each half is a
 * clean number too. Past the last, the top rounds up to a multiple of it. */
const RAIN_TOPS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100];
const LARGEST_RAIN_TOP = 100;
const LEAST_TEMPERATURE_SPAN = 4;
const TEMPERATURE_STEPS = [1, 2, 5, 10];
const LARGEST_STEP = 20;
const MAX_TEMPERATURE_TICKS = 5;
const BAR = { share: 0.6, least: 2, most: 12 } as const;
/** About how wide a character of the 10-unit labels is, to keep labels from overlapping. */
export const CHAR_WIDTH = 5.6;
/** How tall those labels are: the room a night's upright label takes across the graph, so a
 * narrower band gets no label. */
const FONT_SIZE = 10;
const LABEL_GAP = 6;
const DAY_LABEL_INSET = 3;

const round = (value: number) => Math.round(value * 10) / 10;

const PLOT_RIGHT = GRAPH.width - GRAPH.right;
const SNOW_KEY_X = PLOT_RIGHT - 40;

/** The fixed places of the drawing's frame, axes and titles. */
export const GRAPH_LAYOUT = {
  width: GRAPH.width,
  height: GRAPH.height,
  left: GRAPH.left,
  right: PLOT_RIGHT,
  tickX: GRAPH.left - 6,
  dayY: GRAPH.dayRow,
  bandY: GRAPH.temperatureTop,
  bandHeight: GRAPH.rainBottom - GRAPH.temperatureTop,
  temperature: { titleY: GRAPH.temperatureTitle, bottom: GRAPH.temperatureBottom },
  rain: { titleY: GRAPH.rainTitle, bottom: GRAPH.rainBottom },
  snowKey: { x: SNOW_KEY_X, y: GRAPH.rainTitle - 9, labelX: SNOW_KEY_X + 14 },
  town: {
    tickFrom: GRAPH.rainBottom,
    tickTo: GRAPH.townTick,
    nameY: GRAPH.townName,
    timeY: GRAPH.townTime,
  },
} as const;

/** The stops with weather found at their arrival, in trip order; stops before or past the
 * forecast's hours are left out. */
export function graphPoints(
  stops: Stop[],
  arrivals: number[],
  hours: TimedWeather[][],
  days: Span,
  t: TripText,
): GraphPoint[] {
  return stops.flatMap((stop, index) => {
    const time = arrivals[index];
    if (time === undefined) return [];
    const at = weatherAt(hours[index] ?? [], time, days);
    if (at.status !== "found") return [];
    const { weather } = at;
    return [
      {
        index,
        name: stopName(stop, t),
        time,
        rain: weather.precipitation,
        chance: weather.precipitationProbability,
        temperature: weather.temperature,
        snow: conditionKind(weather.code) === "snow",
        code: weather.code,
      },
    ];
  });
}

/** A stretch driven without stopping overnight: from leaving a stop to the night's stop. */
interface Stretch {
  /** The first and last stop on it. */
  first: number;
  last: number;
  from: number;
  to: number;
  /** Where it starts on the graph. */
  x: number;
}

/** Trip time along the graph, each night (a stop where the car waits for the morning)
 * squeezed to a narrow band, so a 12 h night doesn't take half the width. */
export function timeAxis(timeline: TimelineStop[], times: StopTimes) {
  const last = times.arrivals.length - 1;
  const nightStops = timeline.flatMap((stop, index) => {
    const arrival = times.arrivals[index];
    const leaves = times.leaves[index];
    return stop.overnight &&
      arrival !== undefined &&
      leaves !== null &&
      leaves !== undefined &&
      leaves > arrival
      ? [index]
      : [];
  });
  const ends = [...nightStops, last];
  let from = times.arrivals[0] ?? 0;
  let first = 0;
  const spans = ends.map((end) => {
    const span = { first, last: end, from, to: times.arrivals[end] ?? from };
    first = end + 1;
    from = times.leaves[end] ?? span.to;
    return span;
  });
  const driving = spans.reduce((sum, span) => sum + span.to - span.from, 0);
  const band =
    nightStops.length > 0
      ? Math.min(NIGHT_SHARE, MAX_NIGHTS_SHARE / nightStops.length) * PLOT_WIDTH
      : 0;
  const scale = driving > 0 ? (PLOT_WIDTH - band * nightStops.length) / driving : 0;
  let x = GRAPH.left;
  const stretches: Stretch[] = spans.map((span) => {
    const stretch = { ...span, x };
    x += (span.to - span.from) * scale + band;
    return stretch;
  });
  const xAt = (stretch: Stretch, time: number) => round(stretch.x + (time - stretch.from) * scale);
  return {
    stretches,
    band: round(band),
    /** Where stop `index` is reached on the graph. */
    stopX(index: number): number {
      const stretch = stretches.find((each) => index <= each.last) ?? stretches.at(-1);
      return stretch ? xAt(stretch, times.arrivals[index] ?? stretch.from) : GRAPH.left;
    },
    /** Where a moment while driving is on the graph. */
    timeX(time: number): number {
      const stretch = stretches.find((each) => time <= each.to) ?? stretches.at(-1) ?? stretches[0];
      return stretch ? xAt(stretch, Math.max(time, stretch.from)) : GRAPH.left;
    },
  };
}

/** The rain panel's scale: 0 to a round number at or above the wettest hour, at least 2 mm. */
export function rainScale(points: GraphPoint[]) {
  const peak = Math.max(0, ...points.map((point) => point.rain));
  const top =
    RAIN_TOPS.find((each) => each >= peak) ?? Math.ceil(peak / LARGEST_RAIN_TOP) * LARGEST_RAIN_TOP;
  const height = GRAPH.rainBottom - GRAPH.rainTop;
  return {
    top,
    ticks: [0, top / 2, top],
    y: (mm: number) => round(GRAPH.rainBottom - (Math.min(mm, top) / top) * height),
  };
}

/** The temperature panel's scale: whole steps of 1, 2, 5… degrees around the coldest and the
 * warmest, at most five ticks, spanning at least 4 degrees. */
export function temperatureScale(points: GraphPoint[]) {
  const values = points.map((point) => point.temperature);
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (high - low < LEAST_TEMPERATURE_SPAN) {
    const middle = (low + high) / 2;
    low = middle - LEAST_TEMPERATURE_SPAN / 2;
    high = middle + LEAST_TEMPERATURE_SPAN / 2;
  }
  const fits = (step: number) =>
    Math.ceil(high / step) - Math.floor(low / step) + 1 <= MAX_TEMPERATURE_TICKS;
  const step = TEMPERATURE_STEPS.find(fits) ?? LARGEST_STEP;
  const bottom = Math.floor(low / step) * step;
  const top = Math.ceil(high / step) * step;
  const ticks = Array.from(
    { length: (top - bottom) / step + 1 },
    (_, index) => bottom + index * step,
  );
  const height = GRAPH.temperatureBottom - GRAPH.temperatureTop;
  return {
    bottom,
    top,
    ticks,
    y: (celsius: number) =>
      round(GRAPH.temperatureBottom - ((celsius - bottom) / (top - bottom)) * height),
  };
}

/** Labels laid out in priority order, each pulled left to end at the plot's right edge rather
 * than run past it, and dropped where it would overlap one already placed. `textX` is where its
 * text is anchored; `x` stays at the mark it names. */
function placeLabels<T extends { x: number; width: number; anchor: "start" | "middle" | "end" }>(
  labels: T[],
): (T & { textX: number })[] {
  const placed: { from: number; to: number }[] = [];
  const kept: (T & { textX: number })[] = [];
  for (const label of labels) {
    const natural =
      label.anchor === "start"
        ? label.x
        : label.anchor === "end"
          ? label.x - label.width
          : label.x - label.width / 2;
    const from = Math.min(natural, PLOT_RIGHT - label.width);
    const to = from + label.width;
    if (placed.some((other) => from < other.to + LABEL_GAP && to > other.from - LABEL_GAP)) {
      continue;
    }
    placed.push({ from, to });
    kept.push({ ...label, textX: round(label.x + from - natural) });
  }
  return kept.sort((a, b) => a.x - b.x);
}

const textWidth = (...texts: string[]) =>
  Math.max(...texts.map((text) => text.length)) * CHAR_WIDTH;

/** The browser's local midnights between two moments, where a non-stop drive starts a new day. */
export function midnightsBetween(from: number, to: number): number[] {
  const midnights: number[] = [];
  let date = instantDate(from);
  for (;;) {
    date = laterDate(date, 1);
    const midnight = departureInstant(`${date}T00:00`);
    if (midnight === null || midnight >= to) return midnights;
    if (midnight > from) midnights.push(midnight);
  }
}

/** "Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C", or "No rain on the way; …", or
 * "…; 9 °C all the way" when every stop rounds to the same degree. With `forecastEnd`, the
 * last stop the forecast reaches, it speaks only that far: "No rain; 4 to 12 °C; forecast
 * until Lyon". */
export function graphSummary(
  points: GraphPoint[],
  t: GraphText,
  timeZone?: string,
  forecastEnd?: string,
): string {
  const wettest = points.reduce<GraphPoint | null>(
    (best, point) => (best === null || point.rain > best.rain ? point : best),
    null,
  );
  const rain =
    wettest && rainAmount(wettest.rain) > 0
      ? t("trip.graphWettest", {
          rain: rainText(wettest.rain, t),
          place: wettest.name,
          when: t("trip.graphWhen", {
            day: instantWeekday(wettest.time, timeZone),
            time: clockTime(wettest.time, timeZone),
          }),
        })
      : forecastEnd === undefined
        ? t("trip.graphDry")
        : t("trip.graphNoRain");
  const temperatures = points.map((point) => Math.round(point.temperature));
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  if (forecastEnd !== undefined) {
    return min === max
      ? t("trip.graphSummaryEvenUntil", { rain, value: min, place: forecastEnd })
      : t("trip.graphSummaryUntil", { rain, min, max, place: forecastEnd });
  }
  return min === max
    ? t("trip.graphSummaryEven", { rain, value: min })
    : t("trip.graphSummary", { rain, min, max });
}

/** The temperature line as an SVG path, broken at each night so it never draws across one;
 * a lone point on a stretch gets a dot instead. */
function temperatureLine(
  points: GraphPoint[],
  axis: ReturnType<typeof timeAxis>,
  y: (celsius: number) => number,
) {
  const segments = axis.stretches.map((stretch) =>
    points
      .filter((point) => point.index >= stretch.first && point.index <= stretch.last)
      .map((point) => ({ x: axis.stopX(point.index), y: y(point.temperature) })),
  );
  return {
    path: segments
      .filter((segment) => segment.length > 1)
      .map((segment) =>
        segment.map((spot, index) => `${index === 0 ? "M" : "L"}${spot.x} ${spot.y}`).join(" "),
      )
      .join(" "),
    dots: segments.flatMap((segment) => (segment.length === 1 ? segment : [])),
  };
}

/**
 * The rain and temperature along the trip, as positions in the SVG's units and the texts beside
 * them: rain bars (snow hatched) under a temperature line on one time axis, each night a narrow
 * labelled band, days marked at midnight when driving without stops. Null with no weather to show.
 */
export function routeGraph(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes,
  forecast: { days: Span; hours: TimedWeather[][] },
  t: GraphText,
  timeZone?: string,
) {
  const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
  if (points.length === 0) return null;
  const axis = timeAxis(timeline, times);
  const rain = rainScale(points);
  const temperature = temperatureScale(points);
  const departure = times.arrivals[0] ?? 0;
  const end = times.arrivals.at(-1) ?? departure;
  const nights = axis.stretches.slice(0, -1).map((stretch) => ({
    id: `${stretch.last}`,
    index: stretch.last,
    x: axis.stopX(stretch.last),
    width: axis.band,
  }));
  const nightLabels = axis.band < FONT_SIZE ? [] : nightBandLabels(nights, stops, t);
  const midnights = nights.length === 0 ? midnightsBetween(departure, end) : [];
  // The departure's label comes last, so a new day starting just after it keeps its own.
  const dayStarts = [
    ...(nights.length > 0
      ? axis.stretches.slice(1).map((stretch) => ({
          time: stretch.from,
          x: round(stretch.x),
        }))
      : midnights.map((midnight) => ({ time: midnight, x: axis.timeX(midnight) }))),
    { time: departure, x: GRAPH.left },
  ];
  const days = placeLabels(
    dayStarts.map((start) => {
      const label = instantDay(start.time, timeZone);
      return {
        id: `${start.time}`,
        x: round(start.x + DAY_LABEL_INSET),
        width: textWidth(label),
        anchor: "start" as const,
        label,
      };
    }),
  );
  const nightIndexes = new Set(nights.map((night) => night.index));
  const last = stops.length - 1;
  const townOrder = stops
    .map((stop, index) => ({ stop, index }))
    .filter(({ stop, index }) => stop.kind !== "mark" && !nightIndexes.has(index))
    .sort((a, b) => rank(a.stop, a.index, last) - rank(b.stop, b.index, last));
  const towns = placeLabels(
    townOrder.map(({ stop, index }) => {
      const x = axis.stopX(index);
      const time = clockTime(times.arrivals[index] ?? departure, timeZone);
      return {
        id: `${index}:${stop.id}`,
        x,
        width: textWidth(stop.name, time),
        anchor:
          index === 0
            ? ("start" as const)
            : index === last
              ? ("end" as const)
              : ("middle" as const),
        name: stop.name,
        time,
      };
    }),
  );
  const barWidth = round(
    Math.min(BAR.most, Math.max(BAR.least, (BAR.share * PLOT_WIDTH) / points.length)),
  );
  const line = temperatureLine(points, axis, temperature.y);
  // Rain that rounds to 0 mm is dry, as the summary and the table say.
  const wet = points.filter((point) => rainAmount(point.rain) > 0);
  const lastPoint = points.at(-1);
  const forecastEnd = lastPoint && lastPoint.index < stops.length - 1 ? lastPoint.name : undefined;
  const summary = graphSummary(points, t, timeZone, forecastEnd);
  return {
    summary,
    breaks: nights.length === 0 ? midnights.map((midnight) => axis.timeX(midnight)) : [],
    days,
    nights,
    nightLabels,
    towns,
    temperature: {
      ticks: temperature.ticks.map((value) => ({
        value,
        y: temperature.y(value),
        label: t("day.degrees", { value }),
      })),
      path: line.path,
      dots: line.dots,
    },
    rain: {
      ticks: rain.ticks.map((value) => ({
        value,
        y: rain.y(value),
        label: rainText(value, t),
      })),
      bars: wet.map((point) => {
        const y = rain.y(point.rain);
        return {
          id: `${point.index}`,
          x: round(axis.stopX(point.index) - barWidth / 2),
          y,
          width: barWidth,
          height: round(GRAPH.rainBottom - y),
          snow: point.snow,
        };
      }),
      snow: wet.some((point) => point.snow),
    },
    rows: points.map((point) => ({
      id: `${point.index}`,
      name: point.name,
      time: t("trip.graphWhen", {
        day: instantWeekday(point.time, timeZone),
        time: clockTime(point.time, timeZone),
      }),
      condition: conditionText(point.code, t),
      temperature: t("day.degrees", { value: point.temperature }),
      rain: rainText(point.rain, t),
      chance: chanceMark(point.chance, t).text,
    })),
  };
}

/** Each night's town, upright in its band, left out where it would overlap the one before
 * (the table still names every stop). */
function nightBandLabels(
  nights: { id: string; index: number; x: number; width: number }[],
  stops: Stop[],
  t: TripText,
) {
  const y = GRAPH.temperatureTop + 4;
  const labels = placeLabels(
    nights.map((night) => {
      const stop = stops[night.index];
      return {
        id: night.id,
        x: round(night.x + night.width / 2),
        width: FONT_SIZE,
        anchor: "middle" as const,
        name: stop ? stopName(stop, t) : "",
      };
    }),
  );
  return labels.map((label) => ({
    ...label,
    y,
    // Upright text along the band, reading upwards from its foot.
    transform: `rotate(-90 ${label.textX} ${y})`,
  }));
}

/** Which towns get a label first when there is no room for all: the ends, the via, the rest. */
function rank(stop: Stop, index: number, last: number): number {
  if (index === 0) return 0;
  if (index === last) return 1;
  if (stop.kind === "via") return 2;
  return 3 + index;
}

export type RouteGraphView = NonNullable<ReturnType<typeof routeGraph>>;
