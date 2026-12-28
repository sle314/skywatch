import { GRAPH_LAYOUT, round } from "@/trip/graph/graph-layout.helpers";
import type { GraphPoint } from "@/trip/graph/graph-points.helpers";

/** Tops for the rain panel, the least first so a drizzle doesn't fill it; each half is a
 * clean number too. Past the last, the top rounds up to a multiple of it. */
const RAIN_TOPS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100];
const LARGEST_RAIN_TOP = 100;
const LEAST_TEMPERATURE_SPAN = 4;
const TEMPERATURE_STEPS = [1, 2, 5, 10];
const LARGEST_STEP = 20;
const MAX_TEMPERATURE_TICKS = 5;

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
