import type { Translate } from "@/i18n";
import type { RoutePoint } from "@/routing/types";

export type AltitudeText = Translate<
  "trip.graphMetres" | "trip.graphAltitudeSummary" | "trip.graphWithAltitude"
>;

/** Where the profile is drawn: across the plot, between a panel's edges. */
export interface AltitudePanel {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Tick spacings, in metres, the scale picks the smallest of that needs no more than four. */
const STEPS = [50, 100, 200, 250, 500, 1000, 2000];
const MOST_STEPS = 4;
/** Enough points for a smooth line across the drawing's width, however long the road. */
const MOST_POINTS = 360;

const round = (value: number) => Math.round(value * 10) / 10;

/** Round metres around the lowest and highest point, at least one step apart. */
function altitudeScale(low: number, high: number) {
  const step = STEPS.find((each) => (high - low) / each <= MOST_STEPS) ?? (STEPS.at(-1) as number);
  const from = Math.floor(low / step) * step;
  const to = Math.max(Math.ceil(high / step) * step, from + step);
  const ticks: number[] = [];
  for (let value = from; value <= to; value += step) ticks.push(value);
  return { from, to, ticks };
}

/** Every `stride`th point, the highest and the last always kept, so the line reaches the end
 * and its top is the road's. */
function thinned<T>(points: T[], peak: number) {
  const stride = Math.ceil(points.length / MOST_POINTS);
  return stride <= 1
    ? points
    : points.filter(
        (_, index) => index % stride === 0 || index === peak || index === points.length - 1,
      );
}

/** The peak's height beside its dot, on whichever side has room, so it never runs off the
 * drawing or into the panel's title above. */
const LABEL_GAP = 5;
const LABEL_ROOM = 60;

const withHeight = (road: RoutePoint[]) =>
  road.filter((point): point is RoutePoint & { altitude: number } => point.altitude != null);

/** Whether the road's heights are in: two at least, to draw a line between. */
export const hasHeights = (road: RoutePoint[]) => withHeight(road).length >= 2;

/**
 * The road's height along the trip, drawn under the weather on the same axis (`xOf` places a
 * point of the road on it): its line and the area under it, a scale of round metres, and its
 * highest point named. Null until the road's heights are in.
 */
export function altitudeView(
  road: RoutePoint[],
  xOf: (point: RoutePoint) => number,
  panel: AltitudePanel,
  t: AltitudeText,
) {
  const all = withHeight(road);
  if (all.length < 2) return null;
  const heights = all.map((point) => point.altitude);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const highest = all[heights.indexOf(high)];
  const points = thinned(all, heights.indexOf(high));
  const scale = altitudeScale(low, high);
  const y = (metres: number) =>
    round(
      panel.bottom - ((metres - scale.from) / (scale.to - scale.from)) * (panel.bottom - panel.top),
    );
  const x = (point: RoutePoint) => round(Math.min(Math.max(xOf(point), panel.left), panel.right));
  const spots = points.map((point) => ({ x: x(point), y: y(point.altitude) }));
  const line = spots
    .map((spot, index) => `${index === 0 ? "M" : "L"}${spot.x} ${spot.y}`)
    .join(" ");
  const first = spots[0];
  const last = spots.at(-1);
  const peak = highest && { x: x(highest), y: y(high) };
  const labelLeft = peak !== undefined && peak.x > panel.right - LABEL_ROOM;
  const metres = (value: number) => t("trip.graphMetres", { metres: value });
  return {
    line,
    area: first && last ? `${line} L${last.x} ${panel.bottom} L${first.x} ${panel.bottom} Z` : "",
    ticks: scale.ticks.map((value) => ({ value, y: y(value), label: metres(value) })),
    peak: peak && {
      ...peak,
      label: metres(high),
      labelX: labelLeft ? peak.x - LABEL_GAP : peak.x + LABEL_GAP,
      labelAnchor: labelLeft ? ("end" as const) : ("start" as const),
    },
    summary: t("trip.graphAltitudeSummary", { low: Math.round(low), high: Math.round(high) }),
  };
}
