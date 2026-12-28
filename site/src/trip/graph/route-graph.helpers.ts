import type { Translate } from "@/i18n";
import { clockTime, instantDay, weekdayTime } from "@/i18n/format";
import type { RoutePoint } from "@/routing/types";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import {
  type GraphAxis,
  kmAxis,
  kmX,
  midnightsBetween,
  timeAxis,
} from "@/trip/graph/graph-axes.helpers";
import {
  dayLabel,
  FONT_SIZE,
  nightBandLabels,
  placeLabels,
  textWidth,
} from "@/trip/graph/graph-labels.helpers";
import {
  barWidth,
  FULL_FRAME,
  GRAPH_LAYOUT,
  type GraphFrame,
  type GraphLayout,
  graphLayout,
  round,
} from "@/trip/graph/graph-layout.helpers";
import {
  type GraphPoint,
  type GraphPointsText,
  graphPoints,
  graphRows,
  graphSummary,
  wetPoints,
} from "@/trip/graph/graph-points.helpers";
import { rainScale, temperatureScale } from "@/trip/graph/graph-scales.helpers";
import { type AltitudeText, altitudeView, hasHeights } from "@/trip/graph/route-altitude.helpers";
import { watchedRuns } from "@/trip/graph/watched-runs.helpers";
import { type Stop, weatherAt } from "@/trip/stops/stops";
import { rainText } from "@/weather/describe";
import { type Highlight, highlightsOf } from "@/weather/highlights";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

export type GraphText = GraphPointsText &
  AltitudeText &
  Translate<
    | "trip.graphNow"
    | "trip.graphNowSummary"
    | "trip.graphArrival"
    | "trip.graphDistance"
    | "trip.kmFromStart"
  >;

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

/** Which towns get a label first when there is no room for all: the ends, the via, the rest. */
function rank(stop: Stop, index: number, last: number): number {
  if (index === 0) return 0;
  if (index === last) return 1;
  if (stop.kind === "via") return 2;
  return 3 + index;
}
