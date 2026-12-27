import type { Translate } from "@/i18n";
import { clockTime, instantDate, instantDay, weekdayTime } from "@/i18n/format";
import type { RoutePoint } from "@/routing/types";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import { type AltitudeText, altitudeView, hasHeights } from "@/trip/graph/route-altitude.helpers";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import { type Stop, weatherAt } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import { conditionKind } from "@/weather/conditions";
import { chanceMark, conditionText, rainAmount, rainText } from "@/weather/describe";
import { HIGHLIGHTS, type Highlight, highlightsOf } from "@/weather/highlights";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

export type GraphText = TripText &
  AltitudeText &
  Translate<
    | "trip.graphWettest"
    | "trip.graphDry"
    | "trip.graphNoRain"
    | "trip.graphNoRainShown"
    | "trip.graphRainUnknown"
    | "trip.graphSummary"
    | "trip.graphSummaryEven"
    | "trip.graphSummaryUntil"
    | "trip.graphSummaryEvenUntil"
    | "trip.graphSummaryUnshown"
    | "trip.graphSummaryEvenShown"
    | "trip.graphWhen"
    | "trip.graphWettestNow"
    | "trip.graphNow"
    | "trip.graphNowSummary"
    | "trip.graphArrival"
    | "trip.graphDistance"
    | "trip.kmFromStart"
  >;

/** A stop the forecast answered for: where and when, and the weather then. */
export interface GraphPoint {
  /** The stop's index in the trip. */
  index: number;
  name: string;
  time: number;
  /** The stop's own zone, whose clock its time is told by; the viewer's where not known. */
  zone?: string;
  /** Millimetres, or null where the forecast gives none: no bar is drawn. */
  rain: number | null;
  /** Percent, or null where the forecast gives none. */
  chance: number | null;
  temperature: number;
  snow: boolean;
  code: number;
  /** Every kind of weather to watch for the hour brings, ticked or not. */
  highlights: Highlight[];
}

type RainyPoint = GraphPoint & { rain: number };

/** The points whose rain rounds above 0 mm; less reads as dry, as the table says. */
const wetPoints = (points: GraphPoint[]): RainyPoint[] =>
  points.filter((point): point is RainyPoint => point.rain !== null && rainAmount(point.rain) > 0);

/** The graphs that can be drawn, top to bottom, on one axis. */
export const GRAPH_PANELS = ["temperature", "rain", "altitude"] as const;
export type GraphPanel = (typeof GRAPH_PANELS)[number];

/** How wide the drawing is, in its units, and which of its panels it shows. */
export interface GraphFrame {
  width: number;
  panels: readonly GraphPanel[];
}

/** How tall the drawing's 10-unit text is on screen, in rem. */
const TEXT_REM = 0.75;
/** The narrowest drawing: a 40rem box, where a phone scrolls it, at `TEXT_REM`. */
export const MIN_GRAPH_WIDTH = Math.round((40 * 10) / TEXT_REM);
export const FULL_FRAME: GraphFrame = { width: 720, panels: GRAPH_PANELS };
const MARGIN = { left: 48, right: 12, top: 20, dayRow: 12, gap: 6, title: 12, titleRoom: 20 };
const PANEL_HEIGHT: Record<GraphPanel, number> = { temperature: 80, rain: 58, altitude: 52 };
/** The towns' ticks, names and times under the last panel. */
const TOWN_ROWS = { tick: 4, name: 15, time: 27, foot: 36 };
const SNOW_KEY_INSET = 40;

/** A shown panel's title and edges, in the drawing's units. */
export interface PanelPlace {
  titleY: number;
  top: number;
  bottom: number;
}

/** Where everything sits in a drawing of `frame`'s width: the panels it shows, stacked in
 * `GRAPH_PANELS` order (null for one not shown), the towns under the last, the nights' bands
 * down through all of them. */
export function graphLayout({ width, panels }: GraphFrame) {
  const right = width - MARGIN.right;
  let cursor = MARGIN.top;
  const place = (panel: GraphPanel): PanelPlace | null => {
    if (!panels.includes(panel)) return null;
    const top = cursor + MARGIN.titleRoom;
    const placed = { titleY: cursor + MARGIN.title, top, bottom: top + PANEL_HEIGHT[panel] };
    cursor = placed.bottom + MARGIN.gap;
    return placed;
  };
  const temperature = place("temperature");
  const rain = place("rain");
  const altitude = place("altitude");
  const top = (temperature ?? rain ?? altitude)?.top ?? MARGIN.top;
  const bottom = (altitude ?? rain ?? temperature)?.bottom ?? MARGIN.top;
  return {
    width,
    height: bottom + TOWN_ROWS.foot,
    left: MARGIN.left,
    right,
    plotWidth: right - MARGIN.left,
    tickX: MARGIN.left - 6,
    dayY: MARGIN.dayRow,
    bandY: top,
    bandHeight: bottom - top,
    temperature,
    rain,
    altitude,
    snowKey: rain && {
      x: right - SNOW_KEY_INSET,
      y: rain.titleY - 9,
      labelX: right - SNOW_KEY_INSET + 14,
    },
    town: {
      tickFrom: bottom,
      tickTo: bottom + TOWN_ROWS.tick,
      nameY: bottom + TOWN_ROWS.name,
      timeY: bottom + TOWN_ROWS.time,
    },
  };
}

export type GraphLayout = ReturnType<typeof graphLayout>;

/** Every panel at the usual width: what tests and a scale without a drawing go by. */
export const GRAPH_LAYOUT = graphLayout(FULL_FRAME);

/** The drawing's width for a box `pixels` wide, so its 10-unit text is `TEXT_REM` at the
 * browser's font size `remPixels`, never under the narrowest. */
export const graphWidth = (pixels: number, remPixels: number) =>
  Math.max(MIN_GRAPH_WIDTH, Math.round((pixels * 10) / (TEXT_REM * remPixels)));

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

/** The stops with weather found at their arrival, in trip order; stops before or past the
 * forecast's hours are left out. */
export function graphPoints(
  stops: Stop[],
  arrivals: number[],
  hours: TimedWeather[][],
  days: Span,
  t: TripText,
  zones: (string | undefined)[] = [],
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
        zone: zones[index],
        rain: weather.precipitation,
        chance: weather.precipitationProbability,
        temperature: weather.temperature,
        snow: conditionKind(weather.code) === "snow",
        code: weather.code,
        highlights: highlightsOf(weather),
      },
    ];
  });
}

/** Where each stop is across the graph, and the runs of stops the temperature line joins. */
interface GraphAxis {
  stretches: { first: number; last: number }[];
  band: number;
  stopX(index: number): number;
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
export function timeAxis(
  timeline: TimelineStop[],
  times: StopTimes,
  layout: GraphLayout = GRAPH_LAYOUT,
) {
  const plotWidth = layout.plotWidth;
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
      ? Math.min(NIGHT_SHARE, MAX_NIGHTS_SHARE / nightStops.length) * plotWidth
      : 0;
  const scale = driving > 0 ? (plotWidth - band * nightStops.length) / driving : 0;
  let x = layout.left;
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
      return stretch ? xAt(stretch, times.arrivals[index] ?? stretch.from) : layout.left;
    },
    /** Where a moment while driving is on the graph. */
    timeX(time: number): number {
      const stretch = stretches.find((each) => time <= each.to) ?? stretches.at(-1);
      return stretch ? xAt(stretch, Math.max(time, stretch.from)) : layout.left;
    },
  };
}

/** A panel's top and bottom edge, in the drawing's units. */
export interface PanelEdges {
  top: number;
  bottom: number;
}

/** The rain panel's scale: 0 to a round number at or above the wettest hour, at least 2 mm,
 * drawn between `panel`'s edges (the graph's own rain panel by default). */
export function rainScale(
  points: GraphPoint[],
  panel: PanelEdges = GRAPH_LAYOUT.rain ?? { top: 0, bottom: 0 },
) {
  const peak = Math.max(0, ...points.map((point) => point.rain ?? 0));
  const top =
    RAIN_TOPS.find((each) => each >= peak) ?? Math.ceil(peak / LARGEST_RAIN_TOP) * LARGEST_RAIN_TOP;
  const height = panel.bottom - panel.top;
  return {
    top,
    ticks: [0, top / 2, top],
    y: (mm: number) => round(panel.bottom - (Math.min(mm, top) / top) * height),
  };
}

/** The temperature panel's scale: whole steps of 1, 2, 5… degrees around the coldest and the
 * warmest, at most five ticks, spanning at least 4 degrees, drawn between `panel`'s edges (the
 * graph's own temperature panel by default). */
export function temperatureScale(
  points: GraphPoint[],
  panel: PanelEdges = GRAPH_LAYOUT.temperature ?? { top: 0, bottom: 0 },
) {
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
  const height = panel.bottom - panel.top;
  return {
    bottom,
    top,
    ticks,
    y: (celsius: number) => round(panel.bottom - ((celsius - bottom) / (top - bottom)) * height),
  };
}

/** Labels laid out in priority order, each pulled left to end at the plot's right edge rather
 * than run past it, and dropped where it would overlap one already placed. `textX` is where its
 * text is anchored; `x` stays at the mark it names. */
function placeLabels<T extends { x: number; width: number; anchor: "start" | "middle" | "end" }>(
  labels: T[],
  right: number,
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
    const from = Math.min(natural, right - label.width);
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

const QUARTER_HOUR = 15 * 60 * 1000;

/** The midnights in `timeZone` between two moments, where a non-stop drive starts a new day:
 * found by quarter hours, as every zone's offset is a whole number of them. */
export function midnightsBetween(from: number, to: number, timeZone?: string): number[] {
  const midnights: number[] = [];
  let at = Math.ceil(from / QUARTER_HOUR) * QUARTER_HOUR;
  let date = instantDate(from, timeZone);
  for (; at < to; at += QUARTER_HOUR) {
    const next = instantDate(at, timeZone);
    if (next !== date && at > from) midnights.push(at);
    date = next;
  }
  return midnights;
}

/** "Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C", or "No rain on the way; …" (never
 * while a stop's amount is unknown), or "…; 9 °C all the way" when every stop rounds to the
 * same degree. With `until`, the last stop the forecast reaches, it speaks only that far:
 * "No rain; 4 to 12 °C; forecast until Lyon"; with `unshown`, the stops before that left off the
 * graph, only for the stops shown: "No rain at the stops shown; …; 2 stops without a forecast".
 * With `now`, every point is the same hour, so the wettest goes without it. */
export function graphSummary(
  points: GraphPoint[],
  t: GraphText,
  timeZone?: string,
  { until, unshown = 0, now = false }: { until?: string; unshown?: number; now?: boolean } = {},
): string {
  const wettest = wetPoints(points).reduce<RainyPoint | null>(
    (best, point) => (best === null || point.rain > best.rain ? point : best),
    null,
  );
  const rain = wettest
    ? now
      ? t("trip.graphWettestNow", { rain: rainText(wettest.rain, t), place: wettest.name })
      : t("trip.graphWettest", {
          rain: rainText(wettest.rain, t),
          place: wettest.name,
          when: t("trip.graphWhen", weekdayTime(wettest.time, wettest.zone ?? timeZone)),
        })
    : points.some((point) => point.rain === null)
      ? t("trip.graphRainUnknown")
      : unshown > 0
        ? t("trip.graphNoRainShown")
        : until === undefined
          ? t("trip.graphDry")
          : t("trip.graphNoRain");
  const temperatures = points.map((point) => Math.round(point.temperature));
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  let summary: string;
  if (until !== undefined) {
    summary =
      min === max
        ? t("trip.graphSummaryEvenUntil", { rain, value: min, place: until })
        : t("trip.graphSummaryUntil", { rain, min, max, place: until });
  } else if (min !== max) summary = t("trip.graphSummary", { rain, min, max });
  // "All the way" only when every stop is shown.
  else if (unshown > 0) summary = t("trip.graphSummaryEvenShown", { rain, value: min });
  else summary = t("trip.graphSummaryEven", { rain, value: min });
  return unshown > 0 ? t("trip.graphSummaryUnshown", { summary, count: unshown }) : summary;
}

/** The temperature line as an SVG path, broken at each night so it never draws across one;
 * a lone point on a stretch gets a dot instead. */
function temperatureLine(points: GraphPoint[], axis: GraphAxis, y: (celsius: number) => number) {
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
  road: RoutePoint[] = [],
  zones: (string | undefined)[] = [],
  frame: GraphFrame = FULL_FRAME,
  ticked: readonly Highlight[] = [],
) {
  const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t, zones);
  if (points.length === 0) return null;
  const layout = graphLayout(drawableFrame(frame, road));
  const axis = timeAxis(timeline, times, layout);
  // A point of the road is reached between the stops either side of it, in proportion to the
  // driving time between them, so the profile keeps to the time axis and skips the nights.
  const roadX = (point: RoutePoint) => {
    const before = Math.max(
      0,
      stops.findLastIndex((stop) => stop.seconds <= point.seconds),
    );
    const after = Math.min(before + 1, stops.length - 1);
    const from = times.leaves[before] ?? times.arrivals[before] ?? 0;
    const to = times.arrivals[after] ?? from;
    const span = (stops[after]?.seconds ?? 0) - (stops[before]?.seconds ?? 0);
    const share = span > 0 ? (point.seconds - (stops[before]?.seconds ?? 0)) / span : 0;
    return axis.timeX(from + (to - from) * share);
  };
  const departure = times.arrivals[0] ?? 0;
  const end = times.arrivals.at(-1) ?? departure;
  const nights = axis.stretches.slice(0, -1).map((stretch) => ({
    id: `${stretch.last}`,
    index: stretch.last,
    x: axis.stopX(stretch.last),
    width: axis.band,
  }));
  const nightLabels = axis.band < FONT_SIZE ? [] : nightBandLabels(nights, stops, layout, t);
  const midnights = nights.length === 0 ? midnightsBetween(departure, end, timeZone) : [];
  // The departure's label comes last, so a new day starting just after it keeps its own.
  const dayStarts = [
    ...(nights.length > 0
      ? axis.stretches.slice(1).map((stretch) => ({
          time: stretch.from,
          x: round(stretch.x),
        }))
      : midnights.map((midnight) => ({ time: midnight, x: axis.timeX(midnight) }))),
    { time: departure, x: layout.left },
  ];
  const days = placeLabels(
    dayStarts.map((start) => dayLabel(`${start.time}`, start.x, instantDay(start.time, timeZone))),
    layout.right,
  );
  const last = stops.length - 1;
  const lastPoint = points.at(-1);
  const summary = graphSummary(points, t, timeZone, {
    until: lastPoint && lastPoint.index < last ? lastPoint.name : undefined,
    // Points are distinct stops in trip order, so the rest up to the last point are left off.
    unshown: lastPoint ? lastPoint.index + 1 - points.length : 0,
  });
  return {
    frame: layout,
    summary,
    breaks: nights.length === 0 ? midnights.map((midnight) => axis.timeX(midnight)) : [],
    days,
    nights,
    nightLabels,
    watched: watchedRuns(points, axis, layout, ticked, (index) => {
      const leaves = times.leaves[index];
      const at =
        leaves == null ? null : weatherAt(forecast.hours[index] ?? [], leaves, forecast.days);
      return at?.status === "found" ? highlightsOf(at.weather) : [];
    }),
    ...weatherMarks(
      stops,
      points,
      axis,
      layout,
      new Set(nights.map((night) => night.index)),
      (index) => clockTime(times.arrivals[index] ?? departure, zones[index] ?? timeZone),
      t,
    ),
    ...roadProfile(road, roadX, layout, summary, t),
    positionHeading: t("trip.graphArrival"),
    rows: graphRows(
      points,
      (point) => t("trip.graphWhen", weekdayTime(point.time, point.zone ?? timeZone)),
      t,
    ),
  };
}

export type RouteGraphView = NonNullable<ReturnType<typeof routeGraph>>;

/** Draws the graphs for a frame, or null when no stop has weather to show. */
export type GraphDraw = (frame: GraphFrame) => RouteGraphView | null;

/** The road's altitude where its panel is shown (null until the road's heights are in), whether
 * it could be shown, and the drawing's name for assistive technology, which tells it too. */
function roadProfile(
  road: RoutePoint[],
  xOf: (point: RoutePoint) => number,
  layout: GraphLayout,
  summary: string,
  t: GraphText,
) {
  const panel = layout.altitude ?? GRAPH_LAYOUT.altitude;
  const altitude =
    panel && altitudeView(road, xOf, { ...panel, left: layout.left, right: layout.right }, t);
  const shown = layout.altitude && altitude && { ...altitude, ...layout.altitude };
  return {
    altitude: shown,
    hasAltitude: altitude !== null,
    label: shown
      ? t("trip.graphWithAltitude", { weather: summary, altitude: shown.summary })
      : summary,
  };
}

/** Where a point of the road is on the km axis. */
const kmX = (stops: Stop[], layout: GraphLayout) => {
  const from = stops[0]?.km ?? 0;
  const length = (stops.at(-1)?.km ?? from) - from;
  return (point: RoutePoint) =>
    length > 0 ? layout.left + ((point.km - from) / length) * layout.plotWidth : layout.left;
};

/** Distance along the graph from the first stop to the last, for weather all at one moment. */
export function kmAxis(stops: Stop[], layout: GraphLayout = GRAPH_LAYOUT): GraphAxis {
  const from = stops[0]?.km ?? 0;
  const length = (stops.at(-1)?.km ?? from) - from;
  const scale = length > 0 ? layout.plotWidth / length : 0;
  return {
    stretches: [{ first: 0, last: stops.length - 1 }],
    band: 0,
    stopX: (index) => round(layout.left + ((stops[index]?.km ?? from) - from) * scale),
  };
}

/**
 * The graph for a trip without a departure: each stop's weather at `now`'s hour, on a km axis,
 * its caption saying so, since it is not the weather the car will meet. Null with no weather.
 */
export function routeGraphNow(
  stops: Stop[],
  now: number,
  forecast: { days: Span; hours: TimedWeather[][] },
  t: GraphText,
  timeZone?: string,
  road: RoutePoint[] = [],
  frame: GraphFrame = FULL_FRAME,
): RouteGraphView | null {
  const points = graphPoints(
    stops,
    stops.map(() => now),
    forecast.hours,
    forecast.days,
    t,
  );
  if (points.length === 0) return null;
  const layout = graphLayout(drawableFrame(frame, road));
  const km = (index: number) => t("trip.kmFromStart", { km: stops[index]?.km ?? 0 });
  const summary = graphSummary(points, t, timeZone, {
    now: true,
    unshown: stops.length - points.length,
  });
  const caption = t("trip.graphNowSummary", { summary });
  return {
    frame: layout,
    summary: caption,
    breaks: [],
    days: placeLabels(
      [dayLabel("now", layout.left, t("trip.graphNow", weekdayTime(now, timeZone)))],
      layout.right,
    ),
    nights: [],
    nightLabels: [],
    watched: [],
    ...weatherMarks(stops, points, kmAxis(stops, layout), layout, new Set(), km, t),
    ...roadProfile(road, kmX(stops, layout), layout, caption, t),
    positionHeading: t("trip.graphDistance"),
    rows: graphRows(points, (point) => km(point.index), t),
  };
}

const dayLabel = (id: string, x: number, label: string) => ({
  id,
  x: round(x + DAY_LABEL_INSET),
  width: textWidth(label),
  anchor: "start" as const,
  label,
});

/** What both kinds of graph draw from their points: the temperature line and the rain bars with
 * their scales, and the towns along the foot (but `unnamed`), each with `position(index)` under
 * its name. */
function weatherMarks(
  stops: Stop[],
  points: GraphPoint[],
  axis: GraphAxis,
  layout: GraphLayout,
  unnamed: Set<number>,
  position: (index: number) => string,
  t: GraphText,
) {
  const rainPlace = layout.rain;
  const temperaturePlace = layout.temperature;
  const rain = rainPlace && rainScale(points, rainPlace);
  const temperature = temperaturePlace && temperatureScale(points, temperaturePlace);
  const last = stops.length - 1;
  const townOrder = stops
    .map((stop, index) => ({ stop, index }))
    .filter(({ stop, index }) => stop.kind !== "mark" && !unnamed.has(index))
    .sort((a, b) => rank(a.stop, a.index, last) - rank(b.stop, b.index, last));
  const towns = placeLabels(
    townOrder.map(({ stop, index }) => {
      const x = axis.stopX(index);
      const shown = position(index);
      return {
        id: `${index}:${stop.id}`,
        x,
        width: textWidth(stop.name, shown),
        anchor:
          index === 0
            ? ("start" as const)
            : index === last
              ? ("end" as const)
              : ("middle" as const),
        name: stop.name,
        position: shown,
      };
    }),
    layout.right,
  );
  const barSize = barWidth(layout, points.length);
  const wet = wetPoints(points);
  return {
    towns,
    temperature: temperature && {
      ...temperaturePlace,
      ticks: temperature.ticks.map((value) => ({
        value,
        y: temperature.y(value),
        label: t("day.degrees", { value }),
      })),
      ...temperatureLine(points, axis, temperature.y),
    },
    rain: rain && {
      ...rainPlace,
      snowKey: layout.snowKey,
      ticks: rain.ticks.map((value) => ({
        value,
        y: rain.y(value),
        label: rainText(value, t),
      })),
      bars: wet.map((point) => {
        const y = rain.y(point.rain);
        return {
          id: `${point.index}`,
          x: round(axis.stopX(point.index) - barSize / 2),
          y,
          width: barSize,
          height: round(rainPlace.bottom - y),
          snow: point.snow,
        };
      }),
      snow: wet.some((point) => point.snow),
    },
  };
}

/** The frame without the altitude panel until the road's heights are in, so no empty panel is
 * left for it. */
const drawableFrame = (frame: GraphFrame, road: RoutePoint[]): GraphFrame =>
  hasHeights(road)
    ? frame
    : { ...frame, panels: frame.panels.filter((panel) => panel !== "altitude") };

/** The rain bars' width: a share of the plot per point, within bounds. */
const barWidth = (layout: GraphLayout, count: number) =>
  round(Math.min(BAR.most, Math.max(BAR.least, (BAR.share * layout.plotWidth) / count)));

const percent = (part: number, whole: number) => round((part / whole) * 100);

/** Where the drawing's icons line up from a band's right instead, so they stay inside it. */
const ICONS_FROM_RIGHT = 50;

type Watched = { index: number; from: number; to: number; kinds: Highlight[]; opens: boolean };

/** A band over each run of stops bringing weather ticked, naming every kind met, so a stretch of
 * rain reads as one, as on the strips and the map. A night's stop counts on arrival and again on
 * leaving, past its band, and no run crosses a night, which would read as weather all night. */
function watchedRuns(
  points: GraphPoint[],
  axis: GraphAxis,
  layout: GraphLayout,
  ticked: readonly Highlight[],
  leaving: (index: number) => Highlight[],
) {
  const half = barWidth(layout, points.length) / 2;
  const met = (kinds: readonly Highlight[]) =>
    HIGHLIGHTS.filter((kind) => ticked.includes(kind) && kinds.includes(kind));
  const nights = new Set(axis.stretches.slice(0, -1).map((stretch) => stretch.last));
  const marks: Watched[] = points.flatMap((point) => {
    const x = axis.stopX(point.index);
    const arrival = { index: point.index, from: x - half, to: x + half, opens: false };
    if (!nights.has(point.index)) return [{ ...arrival, kinds: met(point.highlights) }];
    const morning = x + axis.band;
    return [
      { ...arrival, kinds: met(point.highlights) },
      {
        index: point.index,
        from: morning - half,
        to: morning + half,
        opens: true,
        kinds: met(leaving(point.index)),
      },
    ];
  });
  const runs: (Watched & { last: number })[] = [];
  let previous: Watched | undefined;
  for (const mark of marks) {
    const run = runs.at(-1);
    const joins =
      run !== undefined &&
      previous !== undefined &&
      run.last === previous.index &&
      previous.kinds.length > 0 &&
      !mark.opens &&
      mark.index === previous.index + 1 &&
      (previous.opens || !nights.has(previous.index));
    previous = mark;
    if (mark.kinds.length === 0) continue;
    if (joins && run) {
      run.last = mark.index;
      run.to = mark.to;
      run.kinds = HIGHLIGHTS.filter(
        (kind) => run.kinds.includes(kind) || mark.kinds.includes(kind),
      );
    } else runs.push({ ...mark, last: mark.index });
  }
  return runs.map((run) => {
    const from = Math.max(run.from, 0);
    const to = Math.min(run.to, layout.width);
    return {
      id: `${run.index}${run.opens ? "-morning" : ""}`,
      kinds: run.kinds,
      left: percent(from, layout.width),
      width: percent(to - from, layout.width),
      top: percent(layout.bandY, layout.height),
      height: percent(layout.bandHeight, layout.height),
      fromRight: percent((from + to) / 2, layout.width) > ICONS_FROM_RIGHT,
    };
  });
}

/** The table's rows, one per point, `position` saying when or where it is. */
const graphRows = (points: GraphPoint[], position: (point: GraphPoint) => string, t: GraphText) =>
  points.map((point) => ({
    id: `${point.index}`,
    name: point.name,
    position: position(point),
    condition: conditionText(point.code, t),
    temperature: t("day.degrees", { value: point.temperature }),
    rain: point.rain === null ? "" : rainText(point.rain, t),
    chance: point.chance === null ? "" : chanceMark(point.chance, t).text,
  }));

/** Each night's town, upright in its band, left out where it would overlap the one before
 * (the table still names every stop). */
function nightBandLabels(
  nights: { id: string; index: number; x: number; width: number }[],
  stops: Stop[],
  layout: GraphLayout,
  t: TripText,
) {
  const y = layout.bandY + 4;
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
    layout.right,
  );
  // Upright, a name runs down the band: one longer than the panels shown would cross the towns.
  const fits = (name: string) => name.length * CHAR_WIDTH <= layout.bandHeight - 4;
  return labels
    .filter((label) => fits(label.name))
    .map((label) => ({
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
