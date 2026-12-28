import { instantDate } from "@/i18n/format";
import type { RoutePoint } from "@/routing/types";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import { GRAPH_LAYOUT, type GraphLayout, round } from "@/trip/graph/graph-layout.helpers";
import type { Stop } from "@/trip/stops/stops";

/** Each night's band, as a share of the plot; nights never take more than half of it. */
const NIGHT_SHARE = 0.04;
const MAX_NIGHTS_SHARE = 0.5;

/** Where each stop is across the graph, and the runs of stops the temperature line joins. */
export interface GraphAxis {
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

/** Where a point of the road is on the km axis. */
export const kmX = (stops: Stop[], layout: GraphLayout) => {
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
