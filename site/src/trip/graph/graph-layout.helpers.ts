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

const BAR = { share: 0.6, least: 2, most: 12 } as const;

export const round = (value: number) => Math.round(value * 10) / 10;

/** The rain bars' width: a share of the plot per point, within bounds. */
export const barWidth = (layout: GraphLayout, count: number) =>
  round(Math.min(BAR.most, Math.max(BAR.least, (BAR.share * layout.plotWidth) / count)));
